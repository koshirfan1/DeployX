# DeployX

Personal tool for sending **live demo websites** to local businesses (e.g. electricians) and tracking who replied.

```
Claude --MCP--> Cloudflare Worker --files--> R2
                     |
                     +--metadata--> Firestore <-- React app on Firebase Hosting (dashboard + /s/:slug viewer)
```

Everything runs on free tiers (Firebase Spark: Hosting/Auth/Firestore; Cloudflare Workers + R2).
No Firebase Cloud Functions are used (they need the paid Blaze plan).

## What it does
- **Claude connector (MCP):** "Ali Electric ka demo bana do" -> page is built, published, link returned.
- **Client link:** `https://<project>.web.app/s/<slug>` - shows only the demo (no DeployX bar), not indexed by search engines.
- **Dashboard:** pipeline per client (Draft / Sent / Replied / Won / Not interested), view counts, **Follow-up due** after 2 days, one-tap WhatsApp with your message template.
- **Security:** only you (Firebase UID) can upload; the MCP URL contains a secret; Firestore rules limit data to its owner.

## Local development
```bash
npm ci
cp .env.example .env     # fill Firebase keys + VITE_WORKER_URL
npm run dev
```
Without Firebase keys the app runs in demo mode (localStorage only).

## Deploy
See `MCP_SETUP.md` (Firebase, Cloudflare, connector, usage).

```bash
npm run build
firebase deploy --only hosting,firestore
wrangler deploy
```

## Layout
- `src/` - React app (dashboard, editor, viewer)
- `worker/src/` - Worker: `index.ts` (routes, /upload), `mcp.ts` (MCP tools), `template.ts` (electrician page), `firestore.ts` (REST client), `auth.ts` (Firebase token check)
- `firestore.rules`, `firestore.indexes.json` - database security and indexes
- `functions/` - **unused** legacy Cloud Function (can be deleted)
