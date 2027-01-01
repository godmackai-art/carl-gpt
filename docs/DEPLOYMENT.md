# CARL GPT — Production Launch, Cloudflare Pages & SEO Guide

## 1. Deployment Architecture
CARL GPT consists of two parts:
1. **Frontend SPA (Cloudflare Pages):** Built with Vite into `dist/` (static HTML, JS/CSS bundles, favicons, `manifest.webmanifest`, `og-image.png`, `robots.txt`, `sitemap.xml`, `_headers`, `_redirects`).
2. **Backend API (`server.ts` on Node.js):** Uses Express, OpenAI SDK, Stripe webhooks (raw body), Firebase Admin token verification, `multer`, `pdf-lib`, `docx`, `pptxgenjs`, `mammoth`, `unpdf`, and `xlsx`. Because these Node-specific dependencies and scheduled background jobs cannot run natively inside Cloudflare Workers isolates without a rewrite, deploy `server.ts` to a Node.js host (Cloud Run, Railway, Fly.io, Render, or VPS) and set `BACKEND_API_URL` on Cloudflare Pages so `/functions/api/[[path]].ts` proxies `/api/*` transparently with zero public caching.

> **Important:** All secret API keys stay strictly on the Node.js backend host. Never place secret keys in Cloudflare Pages `VITE_*` variables or commit them to GitHub.

---

## 2. Cloudflare Pages Build Settings
Connect your GitHub repository in **Cloudflare Dashboard → Workers & Pages → Create → Pages**:
- **Framework preset:** Vite
- **Build command:** `npm run build`
- **Build output directory:** `dist`
- **Root directory:** `/`
- **Node.js version:** `NODE_VERSION=20` (or `22`)

Set these environment variables in **Cloudflare Pages → Settings → Environment variables**:
- `PUBLIC_SITE_URL` — your canonical production domain (e.g. `https://carlgpt.yourdomain.com`, no trailing slash)
- `VITE_PUBLIC_SITE_URL` — same canonical URL (used by client-side `RouteSeo` for dynamic `<link rel="canonical">` and Open Graph URLs)
- `BACKEND_API_URL` — origin of your deployed Node.js `server.ts` service
- Optional Firebase public web config if not using `firebase-applet-config.json`:
  `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_FIRESTORE_DATABASE_ID`

---

## 3. Node.js Backend Environment Variables
Configure these secrets on your Node.js backend host:
- **OpenAI:** `OPENAI_API_KEY` (required), plus optional model overrides (`OPENAI_CHAT_MODEL`, `OPENAI_FAST_MODEL`, `OPENAI_REASONING_MODEL`, `OPENAI_IMAGE_MODEL`, `OPENAI_TRANSCRIBE_MODEL`, `OPENAI_TTS_MODEL`, `OPENAI_REALTIME_MODEL`).
- **Stripe:** `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_MONTHLY_ID` ($10 USD/mo), `STRIPE_PRICE_ANNUAL_ID` ($30 USD/yr).
- **Security & Admin:** `APP_URL`, `PUBLIC_SITE_URL`, `SESSION_SIGNING_SECRET` (random 32+ byte hex), `ADMIN_EMAILS`.
- **Firebase (if running outside AI Studio):** `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`.
- **Optional OAuth Connectors:** `GOOGLE_DRIVE_CLIENT_ID`, `GMAIL_CLIENT_ID`, `GOOGLE_CALENDAR_CLIENT_ID`, `SLACK_CLIENT_ID`, `NOTION_CLIENT_ID`, `DROPBOX_CLIENT_ID`.

---

## 4. Custom Domain, HTTPS & Redirects
1. In **Cloudflare Pages → Custom domains**, attach your root domain and optionally `www`.
2. In **Cloudflare SSL/TLS**, enable **Full (strict)** and **Always Use HTTPS**.
3. Create a Redirect Rule so `www` redirects (`301`) to your single canonical root domain (or vice versa), matching `PUBLIC_SITE_URL`.
4. Rebuild on Cloudflare Pages after setting `PUBLIC_SITE_URL` so `dist/index.html`, `dist/robots.txt`, and `dist/sitemap.xml` contain your exact canonical URL.

---

## 5. Firebase Production Setup
1. **Firebase Console → Authentication → Settings → Authorized domains:** Add your production custom domain (and `*.pages.dev` preview domain if needed).
2. **Sign-in methods:** Confirm **Google** and **Email/Password** are enabled.
3. **Security rules:** Deploy `firestore.rules` and `firebase/storage.rules`, plus `firebase/firestore.indexes.json`. Never weaken rules to public read/write.

---

## 6. Stripe Production Setup
1. Switch Stripe Dashboard from Test Mode to **Live Mode**.
2. Create recurring USD prices:
   - **$10.00 USD / month** → `STRIPE_PRICE_MONTHLY_ID`
   - **$30.00 USD / year** → `STRIPE_PRICE_ANNUAL_ID`
3. Add a webhook endpoint at `https://<your-canonical-domain>/api/stripe/webhook` subscribed to:
   - `checkout.session.completed`
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   - `invoice.payment_failed`
4. Copy the webhook signing secret (`whsec_...`) into `STRIPE_WEBHOOK_SECRET`.
5. Enable **Stripe Customer Portal** so subscribers can manage or cancel plans anytime.

---

## 7. Google Search Console & Optional Analytics
1. Open **Google Search Console** → **Add property** → enter your canonical domain.
2. Verify ownership via **DNS TXT record** in Cloudflare DNS (recommended).
3. Submit your sitemap URL: `https://<your-canonical-domain>/sitemap.xml`.
4. Run **URL Inspection** on `/`, `/pricing`, `/features`, `/about`, `/privacy`, and `/terms` to confirm canonical URLs, `index, follow` status, and rich metadata.
5. Verify `/robots.txt` blocks `/api/`, `/admin`, `/settings`, `/billing`, `/projects`, `/shared/`, and private workspace routes.
6. **Optional Cloudflare Web Analytics:** Enable it in **Cloudflare Dashboard → Analytics & Logs → Web Analytics** (privacy-friendly, cookie-less, never tracks conversation content). Note: `public/_headers` CSP already permits `https://static.cloudflareinsights.com` and `https://cloudflareinsights.com`.

---

## 8. SEO & Pre-Launch Validation Checklist
- [ ] Set `PUBLIC_SITE_URL` and `VITE_PUBLIC_SITE_URL` to your real domain and re-run `npm run build`.
- [ ] Confirm `dist/index.html`, `dist/robots.txt`, and `dist/sitemap.xml` contain no `%PUBLIC_SITE_URL%` tokens or placeholder domains.
- [ ] Verify `/favicon.ico`, `/favicon.svg`, `/favicon-16x16.png`, `/favicon-32x32.png`, `/apple-touch-icon.png`, `/icon-192.png`, `/icon-512.png`, `/icon-512-maskable.png`, `/og-image.png`, and `/manifest.webmanifest` all return `200`.
- [ ] Test social previews with Open Graph / X Card validators on your live domain.
- [ ] Validate JSON-LD (`Organization`, `WebSite`, `SoftwareApplication`) in Google Rich Results Test / Schema.org Validator.
- [ ] Confirm refreshing `/pricing`, `/features`, `/about`, `/privacy`, `/terms`, and `/settings` does not return 404.
- [ ] Confirm `/api/config/status` returns `200` with `Cache-Control: private, no-store, max-age=0` and live integration statuses.
- [ ] Confirm unauthenticated requests to private endpoints return `401` and invalid guest CSRF requests return `403`.
