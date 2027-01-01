# CARL GPT — Setup, Security & Deployment Guide

## 1. Environment Variables
Configure the secrets in your hosting environment (or `.env` locally, copying from `.env.example`):

- **OpenAI (server-side only):** `OPENAI_API_KEY`, plus optional model overrides (`OPENAI_CHAT_MODEL`, `OPENAI_FAST_MODEL`, `OPENAI_REASONING_MODEL`, `OPENAI_IMAGE_MODEL`, `OPENAI_TRANSCRIBE_MODEL`, `OPENAI_TTS_MODEL`, `OPENAI_REALTIME_MODEL`).
- **Stripe (server-side only):** `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, optional `STRIPE_PRICE_MONTHLY_ID` ($10 USD/mo) and `STRIPE_PRICE_ANNUAL_ID` ($30 USD/yr).
- **Admin access:** `ADMIN_EMAILS` (comma-separated verified email addresses; defaults to `stevenevel003@gmail.com`).
- **Firebase web config:** Automatically read from `firebase-applet-config.json` in AI Studio, or override via `VITE_FIREBASE_*` variables on standalone hosts.

## 2. Stripe Setup
1. In Stripe Dashboard, create two recurring USD prices:
   - **Monthly:** `$10.00 USD` recurring monthly → copy Price ID to `STRIPE_PRICE_MONTHLY_ID`.
   - **Annual:** `$30.00 USD` recurring yearly → copy Price ID to `STRIPE_PRICE_ANNUAL_ID`.
   *(If Price IDs are omitted, the backend dynamically passes `price_data` for `$10/mo` and `$30/yr`.)*
2. Configure a Webhook endpoint pointing to:
   `https://<your-domain>/api/stripe/webhook`
3. Subscribe to events:
   - `checkout.session.completed`
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   - `invoice.payment_failed`
4. Copy the webhook signing secret (`whsec_...`) to `STRIPE_WEBHOOK_SECRET`.
5. Enable the **Stripe Customer Portal** in Stripe Billing settings so subscribers can change plans or cancel anytime.

## 3. Firebase Authentication & Security Rules
- **Google Sign-In:** Enabled automatically when provisioned in AI Studio.
- **Email/Password Sign-In:** In the Firebase Console → Authentication → Sign-in method, enable **Email/Password** if you want email registration and password recovery alongside Google Sign-In.
- **Security Rules:** Deploy `firestore.rules` (deployed in AI Studio) and `firebase/storage.rules` (via Firebase Console or CLI) and `firebase/firestore.indexes.json`.
- Review and customize `firestore.rules` before launching to a broad public audience.

## 4. Production Deployment Options
- **Node.js / Cloud Run / Container:** Run `npm run build` followed by `NODE_ENV=production node server.ts` on port `3000` with persistent storage mounted at `.data/` (or swap `server/services/store.ts` to Postgres / Firestore Admin SDK on a user-owned GCP project).
- **Firebase Hosting + Backend / Cloudflare Workers:** Host the static Vite bundle (`dist/`) on Firebase Hosting or Cloudflare Pages and route `/api/*` requests to your Node/Cloud Run backend (so `OPENAI_API_KEY`, `STRIPE_SECRET_KEY`, and `STRIPE_WEBHOOK_SECRET` stay strictly server-side).

## 5. Acceptance Testing Checklist
1. Register a new user (email/password or Google) and confirm profile creation in Firestore.
2. Sign out, sign back in, and test Forgot Password reset email.
3. With Stripe test credentials, subscribe to Monthly ($10/mo) and Annual ($30/yr) and confirm webhook signature updates subscription status.
4. Confirm unsubscribed users see the subscription gate on Chat, Image Studio, and Voice Mode.
5. With `OPENAI_API_KEY`, stream a multi-turn chat, test tool calls, Markdown/code/math rendering, Regenerate, Edit & Resend, and Stop generation.
6. Upload PDF, DOCX, TXT, CSV, and PNG files and ask questions about their content.
7. Generate and edit images, confirm persistence in the gallery, download, and delete.
8. Test speech transcription, 8-voice TTS playback, and WebRTC real-time voice sessions.
9. Test Billing Customer Portal, Settings JSON export, account deletion, Admin console RBAC, and Light/Dark/System themes on desktop and mobile.
