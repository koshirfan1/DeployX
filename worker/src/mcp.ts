/**
 * Minimal remote MCP server (Streamable HTTP, stateless, JSON responses).
 * Lets Claude publish demo sites: files go to R2, project metadata goes to Firestore
 * (so the Firebase-hosted DeployX dashboard and /s/:slug viewer see them).
 *
 * Endpoint: POST /mcp/{MCP_SECRET}
 * The secret in the URL is the only auth (personal use). Keep the URL private.
 */

import type { Env } from './index';
import { getDoc, setDoc, deleteDoc, queryByField } from './firestore';
import { renderElectricianDemo, normalizePhone, isValidPhone } from './template';

const PROTOCOL_VERSION = '2025-03-26';
const STATUSES = ['draft', 'sent', 'replied', 'won', 'lost'] as const;

const INSTRUCTIONS = [
  'DeployX publishes quick demo websites for local businesses (mostly electricians in Pakistan). The owner messages each business on WhatsApp with the demo link.',
  '- For an electrician demo, prefer publish_electrician_demo: consistent, mobile-ready, English/Urdu, with call and WhatsApp buttons.',
  '- For anything custom use publish_site with ONE self-contained index.html: mobile-first, inline CSS/JS, no external images or scripts, large tap-to-call and WhatsApp buttons.',
  '- Never invent facts: no made-up reviews, years of experience, licences, addresses, certifications or prices. Use only what the owner told you; leave a section out rather than faking it.',
  '- Keep a small "Sample demo" note on every page.',
  '- After publishing, give the link on its own line so it can be copied. If asked, also write a short WhatsApp message in Roman Urdu.',
  '- When the owner says a client replied / deal won / not interested, call update_status.',
].join('\n');
const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/;
const MAX_FILES = 50;
const MAX_TOTAL_BYTES = 8 * 1024 * 1024;

const MIME: Record<string, string> = {
  html: 'text/html', htm: 'text/html', css: 'text/css', js: 'text/javascript',
  json: 'application/json', svg: 'image/svg+xml', png: 'image/png',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp',
  ico: 'image/x-icon', woff: 'font/woff', woff2: 'font/woff2', txt: 'text/plain',
};

const mimeFor = (p: string) =>
  MIME[p.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream';

const TOOLS = [
  {
    name: 'publish_site',
    description:
      'Publish (or update) a static demo website and get back a public link to send to the client. ' +
      'Pass the full page as `html` for a single-page site, or `files` for multiple files. ' +
      'If `slug` is omitted a random private-looking one is generated. Re-using a slug overwrites that site.',
    inputSchema: {
      type: 'object',
      properties: {
        html: { type: 'string', description: 'Complete index.html (inline CSS/JS recommended).' },
        files: {
          type: 'array',
          description: 'Extra/multiple files. Use path like "index.html" or "css/style.css".',
          items: {
            type: 'object',
            properties: {
              path: { type: 'string' },
              content: { type: 'string' },
              encoding: { type: 'string', enum: ['utf8', 'base64'], description: 'Default utf8. Use base64 for images/fonts.' },
            },
            required: ['path', 'content'],
          },
        },
        slug: { type: 'string', description: 'Lowercase letters, digits, hyphens (3-50 chars). Optional.' },
        client_name: { type: 'string', description: 'Client/business name, stored for your records.' },
        client_phone: { type: 'string', description: 'Client WhatsApp/phone (e.g. 0300 1234567). Optional; enables one-tap WhatsApp in the dashboard.' },
        title: { type: 'string', description: 'Internal title for the site.' },
      },
    },
  },
  {
    name: 'publish_electrician_demo',
    description:
      'Fastest way to make a demo for an electrician: fills a ready, mobile-first English/Urdu page ' +
      '(services, how it works, tap-to-call and WhatsApp buttons) with the business name, city and phone, publishes it, ' +
      'and returns the link. Nothing else is invented. Re-using a slug updates that demo.',
    inputSchema: {
      type: 'object',
      properties: {
        business_name: { type: 'string', description: 'e.g. "Ali Electric Works"' },
        phone: { type: 'string', description: 'Phone for the Call button, e.g. 0300 1234567' },
        city: { type: 'string', description: 'e.g. "Karachi" (optional)' },
        whatsapp: { type: 'string', description: 'WhatsApp number if different from phone (optional)' },
        slug: { type: 'string', description: 'Optional custom slug; random if omitted.' },
      },
      required: ['business_name', 'phone'],
    },
  },
  {
    name: 'update_status',
    description:
      'Update where a demo is in the owner\'s pipeline: draft, sent, replied, won (client agreed) or lost (not interested).',
    inputSchema: {
      type: 'object',
      properties: {
        slug: { type: 'string' },
        status: { type: 'string', enum: [...STATUSES] },
      },
      required: ['slug', 'status'],
    },
  },
  {
    name: 'list_sites',
    description: 'List all published demo sites with their links, client names and update times.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'delete_site',
    description: 'Permanently delete a published demo site by slug.',
    inputSchema: {
      type: 'object',
      properties: { slug: { type: 'string' } },
      required: ['slug'],
    },
  },
];

type Json = Record<string, any>;

const rpcResult = (id: any, result: unknown) => ({ jsonrpc: '2.0', id, result });
const rpcError = (id: any, code: number, message: string) => ({ jsonrpc: '2.0', id, error: { code, message } });
const toolText = (text: string, isError = false) => ({
  content: [{ type: 'text', text }],
  ...(isError ? { isError: true } : {}),
});

function randomSlug(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(5));
  return 'demo-' + Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 8);
}

function cleanPath(p: string): string | null {
  const parts = String(p).split('/').filter((s) => s && s !== '.');
  if (parts.length === 0 || parts.some((s) => s === '..')) return null;
  return parts.join('/');
}

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const siteLink = (env: Env, origin: string, slug: string) =>
  env.SITE_URL ? `${env.SITE_URL.replace(/\/+$/, '')}/s/${slug}` : `${origin}/s/${slug}/`;

function requireOwner(env: Env): string {
  if (!env.OWNER_UID) throw new Error('OWNER_UID is not configured on the Worker');
  return env.OWNER_UID;
}

async function publishSite(env: Env, origin: string, args: Json) {
  const ownerId = requireOwner(env);
  const slug = (args.slug ? String(args.slug).toLowerCase().trim() : randomSlug());
  if (!SLUG_RE.test(slug)) {
    return toolText('Invalid slug. Use 3-50 chars: lowercase letters, digits and hyphens (not at start/end).', true);
  }

  const files: Array<{ path: string; content: string; encoding?: string }> = [];
  if (typeof args.html === 'string' && args.html.trim()) {
    files.push({ path: 'index.html', content: args.html });
  }
  if (Array.isArray(args.files)) files.push(...args.files);

  if (files.length === 0) return toolText('Nothing to publish: pass `html` or `files`.', true);
  if (files.length > MAX_FILES) return toolText(`Too many files (max ${MAX_FILES}).`, true);
  if (!files.some((f) => cleanPath(f.path) === 'index.html')) {
    return toolText('An index.html is required.', true);
  }

  let total = 0;
  const prepared: Array<{ key: string; body: string | Uint8Array; type: string }> = [];
  for (const f of files) {
    const p = cleanPath(f.path);
    if (!p) return toolText(`Invalid path: ${f.path}`, true);
    let body: string | Uint8Array;
    try {
      body = f.encoding === 'base64' ? b64ToBytes(f.content) : String(f.content ?? '');
    } catch {
      return toolText(`Invalid base64 for ${f.path}`, true);
    }
    total += typeof body === 'string' ? new TextEncoder().encode(body).length : body.length;
    prepared.push({ key: `${slug}/${p}`, body, type: mimeFor(p) });
  }
  if (total > MAX_TOTAL_BYTES) return toolText('Site too large (max 8 MB).', true);

  // Does this slug already exist? Refuse to touch someone else's.
  const slugDoc = await getDoc(env, `slugs/${slug}`);
  if (slugDoc && slugDoc.ownerId !== ownerId) {
    return toolText(`Slug "${slug}" is already taken. Pick another.`, true);
  }

  // 1) files -> R2
  for (const f of prepared) {
    await env.R2_BUCKET.put(f.key, f.body, { httpMetadata: { contentType: f.type } });
  }

  // 2) metadata -> Firestore
  const now = Date.now();
  const name = String(args.title || args.client_name || slug);
  const phoneDigits = args.client_phone ? normalizePhone(String(args.client_phone)) : '';
  if (args.client_phone && !isValidPhone(phoneDigits)) {
    return toolText('client_phone looks invalid. Use a format like 0300 1234567.', true);
  }
  if (slugDoc) {
    const projectId = String(slugDoc.projectId);
    const update: Json = { name, clientName: args.client_name ?? '', fileCount: prepared.length, isPublished: true, updatedAt: now };
    const mask = ['name', 'clientName', 'fileCount', 'isPublished', 'updatedAt'];
    if (phoneDigits) { update.clientPhone = phoneDigits; mask.push('clientPhone'); }
    await setDoc(env, `projects/${projectId}`, update, mask);
  } else {
    const projectId = 'proj_' + crypto.randomUUID().replace(/-/g, '').slice(0, 9);
    await setDoc(env, `projects/${projectId}`, {
      id: projectId,
      name,
      slug,
      clientName: args.client_name ?? '',
      clientPhone: phoneDigits,
      outreachStatus: 'draft',
      ownerId,
      isPublished: true,
      fileCount: prepared.length,
      r2Path: slug,
      viewsCount: 0,
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(env, `slugs/${slug}`, { projectId, ownerId, createdAt: now });
  }

  return toolText(
    `${slugDoc ? 'Updated' : 'Published'} site "${slug}" (${prepared.length} file${prepared.length > 1 ? 's' : ''}).\n` +
      `Link: ${siteLink(env, origin, slug)}`
  );
}

async function listSites(env: Env, origin: string) {
  const ownerId = requireOwner(env);
  const sites = await queryByField(env, 'projects', 'ownerId', ownerId);
  if (sites.length === 0) return toolText('No sites published yet.');
  sites.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
  return toolText(
    sites
      .map(
        (s) =>
          `- ${s.slug}${s.clientName ? ` (${s.clientName})` : ''} → ${siteLink(env, origin, s.slug)} ` +
          `[${s.outreachStatus ?? 'draft'}, ${s.viewsCount ?? 0} views, updated ${new Date(s.updatedAt).toISOString()}]`
      )
      .join('\n')
  );
}

async function deleteSite(env: Env, args: Json) {
  const ownerId = requireOwner(env);
  const slug = String(args.slug ?? '').toLowerCase().trim();
  if (!SLUG_RE.test(slug)) return toolText('Invalid slug.', true);

  const slugDoc = await getDoc(env, `slugs/${slug}`);
  if (!slugDoc) return toolText(`No site found with slug "${slug}".`, true);
  if (slugDoc.ownerId !== ownerId) return toolText('That site belongs to someone else.', true);

  const keys: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await env.R2_BUCKET.list({ prefix: `${slug}/`, cursor });
    keys.push(...page.objects.map((o) => o.key));
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  for (let i = 0; i < keys.length; i += 1000) {
    await env.R2_BUCKET.delete(keys.slice(i, i + 1000));
  }

  await deleteDoc(env, `projects/${slugDoc.projectId}`);
  await deleteDoc(env, `slugs/${slug}`);
  return toolText(`Deleted site "${slug}" (${keys.length} files).`);
}

async function publishElectricianDemo(env: Env, origin: string, args: Json) {
  const { html, error } = renderElectricianDemo({
    businessName: String(args.business_name ?? ''),
    city: args.city ? String(args.city) : undefined,
    phone: String(args.phone ?? ''),
    whatsapp: args.whatsapp ? String(args.whatsapp) : undefined,
  });
  if (error) return toolText(error, true);

  return publishSite(env, origin, {
    html,
    slug: args.slug,
    client_name: String(args.business_name).trim(),
    client_phone: args.phone,
    title: String(args.business_name).trim(),
  });
}

async function updateStatus(env: Env, args: Json) {
  const ownerId = requireOwner(env);
  const slug = String(args.slug ?? '').toLowerCase().trim();
  const status = String(args.status ?? '');
  if (!SLUG_RE.test(slug)) return toolText('Invalid slug.', true);
  if (!(STATUSES as readonly string[]).includes(status)) {
    return toolText(`Invalid status. Use one of: ${STATUSES.join(', ')}.`, true);
  }

  const slugDoc = await getDoc(env, `slugs/${slug}`);
  if (!slugDoc) return toolText(`No site found with slug "${slug}".`, true);
  if (slugDoc.ownerId !== ownerId) return toolText('That site belongs to someone else.', true);

  const path = `projects/${slugDoc.projectId}`;
  const project = await getDoc(env, path);
  const update: Json = { outreachStatus: status };
  const mask = ['outreachStatus'];
  if (status === 'sent' && project?.outreachStatus !== 'sent') {
    update.sentAt = Date.now();
    mask.push('sentAt');
  }
  await setDoc(env, path, update, mask);
  return toolText(`Status of "${slug}" is now "${status}".`);
}

async function handleMessage(msg: Json, env: Env, origin: string): Promise<Json | null> {
  const { id, method, params } = msg;

  // Notifications have no id and need no response.
  if (id === undefined || id === null) return null;

  switch (method) {
    case 'initialize':
      return rpcResult(id, {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: { name: 'deployx', version: '1.1.0' },
        instructions: INSTRUCTIONS,
      });
    case 'ping':
      return rpcResult(id, {});
    case 'tools/list':
      return rpcResult(id, { tools: TOOLS });
    case 'tools/call': {
      const name = params?.name;
      const args = params?.arguments ?? {};
      try {
        if (name === 'publish_site') return rpcResult(id, await publishSite(env, origin, args));
        if (name === 'publish_electrician_demo') return rpcResult(id, await publishElectricianDemo(env, origin, args));
        if (name === 'update_status') return rpcResult(id, await updateStatus(env, args));
        if (name === 'list_sites') return rpcResult(id, await listSites(env, origin));
        if (name === 'delete_site') return rpcResult(id, await deleteSite(env, args));
        return rpcError(id, -32602, `Unknown tool: ${name}`);
      } catch (err: any) {
        return rpcResult(id, toolText(`Tool failed: ${err?.message ?? err}`, true));
      }
    }
    default:
      return rpcError(id, -32601, `Method not found: ${method}`);
  }
}

function timingSafeEqual(a: string, b: string): boolean {
  const ea = new TextEncoder().encode(a);
  const eb = new TextEncoder().encode(b);
  if (ea.length !== eb.length) return false;
  let diff = 0;
  for (let i = 0; i < ea.length; i++) diff |= ea[i] ^ eb[i];
  return diff === 0;
}

export async function handleMcp(request: Request, env: Env, secretFromUrl: string): Promise<Response> {
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

  if (!env.MCP_SECRET || !timingSafeEqual(secretFromUrl, env.MCP_SECRET)) {
    return json({ error: 'Not Found' }, 404);
  }

  if (request.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'POST' } });
  }

  let payload: Json | Json[];
  try {
    payload = await request.json();
  } catch {
    return json(rpcError(null, -32700, 'Parse error'), 400);
  }

  const origin = new URL(request.url).origin;

  if (Array.isArray(payload)) {
    const out = (await Promise.all(payload.map((m) => handleMessage(m, env, origin)))).filter(Boolean);
    return out.length ? json(out) : new Response(null, { status: 202 });
  }

  const res = await handleMessage(payload, env, origin);
  return res ? json(res) : new Response(null, { status: 202 });
}
