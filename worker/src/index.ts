/**
 * DeployX Cloudflare Worker
 * Serves static website assets from R2 bucket and handles file uploads.
 *
 * Routes:
 *   GET  /s/{slug}/{file*}   - Serve site assets (index.html, css, js, images)
 *   GET  /s/{slug}            - Serve index.html for a site
 *   POST /upload/{slug}       - Upload files (JSON array of {path, content, mimeType})
 */

import { handleMcp } from './mcp';
import { isOwnerRequest } from './auth';

export interface Env {
  R2_BUCKET: R2Bucket;
  MCP_SECRET: string;
  FIREBASE_SA: string;   // service account JSON (secret)
  OWNER_UID: string;     // your Firebase Auth UID (var)
  SITE_URL?: string;     // e.g. https://deployx-a5493.web.app (var)
  FIREBASE_PROJECT_ID: string; // e.g. deployx-a5493 (var) - used to verify login tokens
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

const MIME_TYPES: Record<string, string> = {
  html: 'text/html',
  htm: 'text/html',
  css: 'text/css',
  js: 'text/javascript',
  json: 'application/json',
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  ico: 'image/x-icon',
  woff: 'font/woff',
  woff2: 'font/woff2',
  ttf: 'font/ttf',
  otf: 'font/otf',
  txt: 'text/plain',
};

const MAX_UPLOAD_FILES = 200;
const FORBIDDEN_EXT = /\.(php|exe|sh|bat|cmd|py|pl|cgi|rb|jar|env|config|htaccess)$/i;

function getMimeType(filePath: string): string {
  const ext = filePath.split('.').pop()?.toLowerCase();
  return ext ? (MIME_TYPES[ext] || 'application/octet-stream') : 'application/octet-stream';
}

function sanitizePath(filePath: string): string {
  // Prevent directory traversal
  const normalized = filePath.replace(/\.\./g, '').replace(/^\/+/, '');
  return normalized;
}

async function serveFile(bucket: R2Bucket, key: string): Promise<Response> {
  const object = await bucket.get(key);

  if (!object) {
    return new Response(JSON.stringify({ error: `File not found: ${key}` }), {
      status: 404,
      headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
    });
  }

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set('Access-Control-Allow-Origin', '*');
  // Short cache so revisions show up quickly; demos should never be indexed.
  headers.set('Cache-Control', 'public, max-age=60');
  headers.set('X-Robots-Tag', 'noindex, nofollow');

  // Override content-type based on extension for correctness
  const ct = getMimeType(key);
  if (ct) {
    headers.set('Content-Type', ct);
  }

  return new Response(object.body, { headers });
}

async function handleUpload(request: Request, bucket: R2Bucket, slug: string): Promise<Response> {
  const contentType = request.headers.get('Content-Type') || '';

  if (!contentType.includes('application/json')) {
    return new Response(
      JSON.stringify({ error: 'Content-Type must be application/json' }),
      { status: 400, headers: { 'Content-Type': 'application/json', ...CORS_HEADERS } }
    );
  }

  let body: { files: Array<{ path: string; content: string; mimeType?: string; encoding?: 'utf8' | 'base64' }> };
  try {
    body = await request.json();
  } catch {
    return new Response(
      JSON.stringify({ error: 'Invalid JSON body' }),
      { status: 400, headers: { 'Content-Type': 'application/json', ...CORS_HEADERS } }
    );
  }

  if (!body.files || !Array.isArray(body.files)) {
    return new Response(
      JSON.stringify({ error: 'Missing files array' }),
      { status: 400, headers: { 'Content-Type': 'application/json', ...CORS_HEADERS } }
    );
  }

  if (body.files.length > MAX_UPLOAD_FILES) {
    return new Response(
      JSON.stringify({ error: `Too many files (max ${MAX_UPLOAD_FILES})` }),
      { status: 413, headers: { 'Content-Type': 'application/json', ...CORS_HEADERS } }
    );
  }

  const uploaded: string[] = [];
  const errors: string[] = [];

  for (const file of body.files) {
    try {
      const cleanPath = sanitizePath(file.path);
      if (!cleanPath) {
        errors.push(`Invalid path: ${file.path}`);
        continue;
      }
      if (FORBIDDEN_EXT.test(cleanPath)) {
        errors.push(`File type not allowed: ${file.path}`);
        continue;
      }

      const content = typeof file.content === 'string' ? file.content : '';
      const r2Key = `${slug}/${cleanPath}`;

      let data: string | Uint8Array = content;
      if (file.encoding === 'base64') {
        const bin = atob(content);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        data = bytes;
      }

      await bucket.put(r2Key, data, {
        httpMetadata: {
          contentType: file.mimeType || getMimeType(cleanPath),
        },
      });

      uploaded.push(r2Key);
    } catch (err: any) {
      errors.push(`Failed to upload ${file.path}: ${err.message}`);
    }
  }

  return new Response(
    JSON.stringify({ success: errors.length === 0, uploaded, errors }),
    {
      status: errors.length === 0 ? 200 : 207,
      headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
    }
  );
}

export default {
  async fetch(
    request: Request,
    env: Env,
    _ctx: ExecutionContext
  ): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    // CORS preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: CORS_HEADERS });
    }

    // Route: POST /mcp/{secret} - MCP server for Claude connector
    const mcpMatch = path.match(/^\/mcp\/([A-Za-z0-9_-]+)\/?$/);
    if (mcpMatch) {
      return handleMcp(request, env, mcpMatch[1]);
    }

    // Route: GET /s/{slug}/{file*} - serve site asset
    const serveMatch = path.match(/^\/s\/([a-zA-Z0-9_-]+)\/(.+)$/);
    if (serveMatch && request.method === 'GET') {
      const [, slug, filePath] = serveMatch;
      const key = `${slug}/${sanitizePath(filePath)}`;
      return serveFile(env.R2_BUCKET, key);
    }

    // Route: GET /s/{slug} - serve index.html
    const serveRootMatch = path.match(/^\/s\/([a-zA-Z0-9_-]+)\/?$/);
    if (serveRootMatch && request.method === 'GET') {
      const [, slug] = serveRootMatch;
      return serveFile(env.R2_BUCKET, `${slug}/index.html`);
    }

    // Route: POST /upload/{slug} - upload files to R2
    const uploadMatch = path.match(/^\/upload\/([a-zA-Z0-9_-]+)\/?$/);
    if (uploadMatch && request.method === 'POST') {
      const [, slug] = uploadMatch;
      if (!(await isOwnerRequest(request, env))) {
        return new Response(
          JSON.stringify({ error: 'Unauthorized: please log in as the site owner' }),
          { status: 401, headers: { 'Content-Type': 'application/json', ...CORS_HEADERS } }
        );
      }
      return handleUpload(request, env.R2_BUCKET, slug);
    }

    return new Response(
      JSON.stringify({ error: 'Not Found' }),
      { status: 404, headers: { 'Content-Type': 'application/json', ...CORS_HEADERS } }
    );
  },
};