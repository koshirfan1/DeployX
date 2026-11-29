/**
 * Verifies Firebase Auth ID tokens inside the Worker (RS256 via WebCrypto),
 * so /upload can be restricted to the site owner without any SDK or paid plan.
 */

import type { Env } from './index';

const JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

let jwksCache: { keys: JsonWebKey[] & { kid?: string }[]; exp: number } | null = null;

const b64urlToBytes = (s: string) => {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=');
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

const parseJson = (s: string) => JSON.parse(new TextDecoder().decode(b64urlToBytes(s)));

async function getKey(kid: string): Promise<CryptoKey | null> {
  const now = Date.now();
  const find = () => jwksCache?.keys.find((k: any) => k.kid === kid) as JsonWebKey | undefined;

  let jwk = jwksCache && jwksCache.exp > now ? find() : undefined;
  if (!jwk) {
    const res = await fetch(JWKS_URL);
    if (!res.ok) return null;
    const data = (await res.json()) as { keys: any[] };
    jwksCache = { keys: data.keys, exp: now + 60 * 60 * 1000 };
    jwk = find();
  }
  if (!jwk) return null;
  return crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify']
  );
}

export async function verifyFirebaseIdToken(token: string, projectId: string): Promise<{ uid: string } | null> {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [h, p, s] = parts;

    const header = parseJson(h);
    if (header.alg !== 'RS256' || !header.kid) return null;

    const key = await getKey(header.kid);
    if (!key) return null;

    const ok = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      key,
      b64urlToBytes(s),
      new TextEncoder().encode(`${h}.${p}`)
    );
    if (!ok) return null;

    const claims = parseJson(p);
    const now = Math.floor(Date.now() / 1000);
    if (claims.aud !== projectId) return null;
    if (claims.iss !== `https://securetoken.google.com/${projectId}`) return null;
    if (typeof claims.exp !== 'number' || claims.exp <= now) return null;
    if (typeof claims.iat !== 'number' || claims.iat > now + 300) return null;
    if (typeof claims.sub !== 'string' || !claims.sub) return null;
    return { uid: claims.sub };
  } catch {
    return null;
  }
}

/** Returns true only if the request carries a valid Firebase token for OWNER_UID. */
export async function isOwnerRequest(request: Request, env: Env): Promise<boolean> {
  if (!env.OWNER_UID || !env.FIREBASE_PROJECT_ID) return false;
  const header = request.headers.get('Authorization') || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) return false;
  const user = await verifyFirebaseIdToken(match[1], env.FIREBASE_PROJECT_ID);
  return !!user && user.uid === env.OWNER_UID;
}
