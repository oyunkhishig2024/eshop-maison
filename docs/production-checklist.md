# Maison: production checklist

Everything here needs an account, a domain, money or a decision, so only the owner can do it. Run `npm run preflight` at any time: it checks your env against the production rules and prints variable names only, never values.

## 0. Public demo (current state)

While `DEMO_MODE` and `VERIFY_MN_MODE` are unset in Netlify, the site builds as a public demo (default in `next.config.ts`). Demo mode lets the production deploy run with mock payments and without the integration keys, and shows a demo notice on every shop page. Anyone who signs in can place fake "paid" orders, and they are written to the connected database. It cannot be combined with `VERIFY_MN_MODE=live`.

- [ ] Before real sales: set `VERIFY_MN_MODE=live` (this turns the demo default off; delete `DEMO_MODE` if you set it), switch to a clean production database, and complete section 1. `npm run preflight` reports an error while `DEMO_MODE=true`.

## 1. Before real sales (blocking)

**Verify.MN (payments)**
- [ ] Verify.MN project and brand created, QPay enabled, bank account linked, 2% plan chosen, balance topped up (a zero balance returns `INSUFFICIENT_BALANCE` and customers cannot pay).
- [ ] `VERIFY_MN_MODE=live`, `VERIFY_MN_API_KEY`, `VERIFY_MN_CALLBACK_SECRET` set in Netlify (production context). Callback URL registered in Verify.MN: `https://<domain>/api/verify/qpay/callback`.
- [ ] **Real 100₮ test on a preview deploy** (admin dashboard → "100₮-ийн туршилтын төлбөр"): pay with a real bank app, watch the order become `paid`, check the confirmation email, then refund it by bank transfer. Nothing in this repo has ever talked to the real Verify.MN, and the callback signature check on the hosted (re-encoded) query is only unit-tested.
- [ ] Rotating the callback secret: set the new one as `VERIFY_MN_CALLBACK_SECRET` and move the old one to `VERIFY_MN_CALLBACK_SECRET_PREVIOUS`; both are accepted; remove the old one later.

**eBarimt / VAT** (decision for your accountant)
- [ ] You are a VAT payer. `EBARIMT_ENABLED=false` means no receipts are issued automatically. Decide with the accountant whether to enable it (needs eBarimt seller registration in Verify.MN) or issue receipts by hand.

**Domain, email**
- [ ] Domain bought and added to Netlify; `NEXT_PUBLIC_APP_URL=https://<domain>` (used for callbacks, email links, sitemap, Open Graph). If unset, Netlify builds use the site's own address.
- [ ] Resend: domain verified (SPF/DKIM), `RESEND_API_KEY`, `EMAIL_FROM="Maison <orders@<domain>>"`, `ADMIN_ALERT_EMAIL` set. Send yourself a real order through to confirm delivery: email sending has only been tested against a fake transport.
- [ ] Neon Auth: add the domain to trusted domains; Google OAuth credentials if you want Google sign-in (the button exists on the sign-in page).

**Hosting (Netlify)**
- [ ] Connect the GitHub repo to a Netlify site. Build settings come from `netlify.toml`. If a Vercel project is also connected to the repo, disconnect it (`vercel.json` is only kept so Vercel remains possible).
- [ ] Set variables in the Netlify UI, not in `netlify.toml` (values there never reach functions at runtime). Each needs the **Builds** and **Functions** scopes.
- [ ] Tick "Contains secret values" only for real secrets (database URLs, cookie secret, API keys, callback secret, `CRON_SECRET`). Never for `NEXT_PUBLIC_*`: those are meant to be in the built site and secret scanning would fail the build.
- [ ] Production needs every variable `npm run preflight` asks for. A production deploy with mock mode or missing keys fails the build on purpose once demo mode is off (`VERIFY_MN_MODE=live` or `DEMO_MODE=false`); deploy previews allow mock mode.
- [ ] `CRON_SECRET` set (16+ chars). The scheduled function `netlify/functions/reconcile.mts` calls `/api/cron/reconcile` every 5 minutes, on the published (production) deploy only.
- [ ] Deploy previews of this public repo have public URLs: in mock mode anyone with the link can "pay". Never point them at the production database or give them live Verify.MN keys.
- [ ] Check the Netlify plan's terms and usage limits cover a commercial shop before real sales.
- [ ] Run migrations against the production database: `npm run db:migrate` (with production `DATABASE_URL_UNPOOLED`). Pending at the time of writing: `0004_drop_confirmation_sent_at` (drops an unused column).
- [ ] Production Neon project has backups/point-in-time restore on a plan you are happy with; the app's `DATABASE_URL` is the pooled host, `DATABASE_URL_UNPOOLED` the direct host.

**AI and abuse protection**
- [ ] `OPENAI_API_KEY` with a monthly spending cap set in the OpenAI dashboard (plan: about $20/month). Check that `gpt-6.2-sol` is available to your key.
- [ ] Fingerprint: production keys, `NEXT_PUBLIC_FINGERPRINT_REGION` matches your workspace, Bot Detection enabled, your domain added to allowed origins. Open the chat in a normal browser and send a message (headless Chrome is flagged as a bot, so this was never exercised end to end).
- [ ] `STYLIST_MODE` unset or `live`. `SHOW_MOCK_AI` unset or `false`.

**Content**
- [ ] Your own products, photos and video uploaded through the admin editor (ImageKit keys set). The seeded catalog and hero video are samples.
- [ ] Production database seeded with `npm run db:seed -- --catalog-only` **or not at all**. Never the full seed: it creates fake customers, orders and reviews. The script refuses `--reset` and skips orders when `VERCEL_ENV=production` (local runs on Netlify setups rely on the next one) or `VERIFY_MN_MODE=live`.
- [ ] First admin: promote your account to admin from the Neon console (SQL on `neon_auth."user".role`), not through the app.
- [ ] **Legal pages reviewed by a lawyer.** `/legal/*` are drafts; fill every `[bracket]` (company name, registration number, address, retention periods, return window) and remove the draft notice (`LEGAL_DRAFT_NOTICE` in `src/lib/legal.ts`).
- [ ] Company details in the footer/emails if you want them there.

## 2. Soon after launch

- [ ] Error monitoring (none yet: Netlify function logs only). Digest codes shown on the error pages match the server logs.
- [ ] Content-Security-Policy header (basic security headers are set in `next.config.ts`; CSP needs nonces because of Fingerprint, ImageKit and the video player).
- [ ] Look at the admin dashboard daily at first: failed emails, orders stuck in `paid_needs_refund`, `result_unknown` receipts.
- [ ] Standard shipping 6,000₮ may not cover furniture delivery costs; revisit after a few real deliveries.

## 3. Verified in this repository

- Unit and database tests run in CI against a throwaway Postgres (payments, refunds, stock races, callback replay, email outbox).
- Browser tests (`npm run test:e2e`) run locally against the dev database; CI does not run them.
- Never verified: real Verify.MN, real Resend delivery, a real Fingerprint browser session, real OpenAI answers.
