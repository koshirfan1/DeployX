/**
 * DeployX Cloudflare Worker
 * Serves static website assets from R2 bucket and handles file uploads.
 *
 * Routes:
 *   GET  /s/{slug}/{file*}   - Serve site assets (index.html, css, js, images)
 *   GET  /s/{slug}            - Serve index.html for a site
 *   POST /upload/{slug}       - Upload files (JSON array of {path, content, mimeType})
 */

export interface Env {
  R2_BUCKET: R2Bucket;
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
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
  headers.set('Cache-Control', 'public, max-age=3600');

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

  let body: { files: Array<{ path: string; content: string; mimeType?: string }> };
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

  const uploaded: string[] = [];
  const errors: string[] = [];

  for (const file of body.files) {
    try {
      const cleanPath = sanitizePath(file.path);
      if (!cleanPath) {
        errors.push(`Invalid path: ${file.path}`);
        continue;
      }

      const content = typeof file.content === 'string' ? file.content : '';
      const r2Key = `${slug}/${cleanPath}`;

      await bucket.put(r2Key, content, {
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
      return handleUpload(request, env.R2_BUCKET, slug);
    }

    return new Response(
      JSON.stringify({ error: 'Not Found' }),
      { status: 404, headers: { 'Content-Type': 'application/json', ...CORS_HEADERS } }
    );
  },
};