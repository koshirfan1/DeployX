# DeployX + Claude (MCP) setup

```
Claude --MCP--> Cloudflare Worker --files--> R2 (storage)
                      |
                      +--metadata--> Firestore  <--- Firebase-hosted DeployX site (dashboard + /s/:slug viewer)
Client link:  https://deployx-a5493.web.app/s/<slug>
```
Everything stays on free tiers: Firebase Spark (Hosting + Auth + Firestore), Cloudflare Workers + R2.
No Cloud Functions are used (they need Blaze), so `functions/` is not required.

## 1. Firebase
1. Firebase Console -> Authentication -> sign in once on your site, then copy **your UID**
   (Authentication -> Users).
2. Project settings -> Service accounts -> **Generate new private key** (downloads a JSON).
3. Deploy rules/indexes/site:
   ```bash
   npm ci && npm run build
   firebase deploy --only hosting,firestore
   ```
   Check your real hosting URL (usually https://deployx-a5493.web.app) and fix `SITE_URL` in
   `wrangler.toml` if different.

## 2. Cloudflare
```bash
npm i -g wrangler && wrangler login
wrangler r2 bucket create deployx-assets
# edit wrangler.toml: OWNER_UID (FIREBASE_PROJECT_ID is already set)
# edit wrangler.toml: OWNER_UID = "<your firebase uid>", SITE_URL = "<your hosting url>"
wrangler secret put MCP_SECRET        # long random string:  openssl rand -hex 24
wrangler secret put FIREBASE_SA       # paste the ENTIRE service-account JSON
wrangler deploy
```
Put the printed Worker URL in the site's `.env` as `VITE_WORKER_URL`, then rebuild + `firebase deploy --only hosting`.

## 3. Claude connector
Settings -> Connectors -> Add custom connector
URL: `https://deployx-worker.<you>.workers.dev/mcp/<MCP_SECRET>`
(The URL is the password - keep it private.)

## 4. Use
"Ali Electric (Karachi) ka simple electrician demo bana ke publish kar do"
Claude calls `publish_site` and gives you the link to send.

Tools:
- `publish_electrician_demo` (business_name, phone, city?, whatsapp?, slug?) - ready bilingual page, fastest
- `publish_site` (html/files, slug?, client_name?, client_phone?, title?) - any custom page
- `update_status` (slug, status: draft/sent/replied/won/lost) - your pipeline
- `list_sites`, `delete_site`

Same slug again = update that demo (status and view count are kept).
