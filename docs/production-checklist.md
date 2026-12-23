# Maison: production checklist

Everything here needs an account, a domain, money or a decision, so only the owner can do it. Run `npm run preflight` at any time: it checks your env against the production rules and prints variable names only, never values.

## 1. Before real sales (blocking)

**Verify.MN (payments)**
- [ ] Verify.MN project and brand created, QPay enabled, bank account linked, 2% plan chosen, balance topped up (a zero balance returns `INSUFFICIENT_BALANCE` and customers cannot pay).
- [ ] `VERIFY_MN_MODE=live`, `VERIFY_MN_API_KEY`, `VERIFY_MN_CALLBACK_SECRET` set in Netlify (production context). Callback URL registered in Verify.MN: `https://<domain>/api/verify/qpay/callback`.
- [ ] **Real 100₮ test on a preview deploy** (admin dashboard → "100₮-ийн туршилтын төлбөр"): pay with a real bank app, watch the order become `paid`, check the confirmation email, then refund it by bank transfer. Nothing in this repo has ever talked to the real Verify.MN, and the callback signature check on the hosted (re-encoded) query is only unit-tested.
- [ ] Rotating the callback secret: set the new one as `VERIFY_MN_CALLBACK_SECRET` and move the old one to `VERIFY_MN_CALLBACK_SECRET_PREVIOUS`; both are accepted; remove the old one later.

**Payee: personal account, no VAT**
- [ ] The payout account is your **personal** bank account, entered only in the Verify.MN console (project → **QPay** tab → **Тохиргоо**). Confirm the holder name the console shows is yours. Never put the account number in this repo.
- [ ] `NEXT_PUBLIC_VAT_PAYER=false` (the default): prices carry no VAT wording, orders and emails have no VAT line, mock e-receipts show VAT 0. If you ever register for VAT, set it to `true`, and also register the project as a VAT payer in Verify.MN's **eBarimt** tab.
- [ ] Ask an accountant: (1) must you register as an individual business operator to sell regularly into a personal account (Verify.MN's docs only say no company is needed for the payment side); (2) must you issue e-receipts. `EBARIMT_ENABLED=false` means none are issued. Verify.MN's eBarimt tab accepts a 12-digit personal ID instead of a company registry number, and you must confirm the connection request on e-invoice.ebarimt.mn before receipts work.
- [ ] Legal drafts: replace the `[Овог нэр]`, `[РД]`, address and phone brackets in `src/lib/legal.ts` with your own details.

**Domain, email**
- [ ] Domain bought and added to Netlify; `NEXT_PUBLIC_APP_URL=https://<domain>` (used for callbacks, email links, sitemap, Open Graph).
- [ ] Order emails go through Verify.MN (`POST /email`, 10 ₮ each from the balance, sent from `notification@verify.mn` / `receipt@verify.mn`; no domain or DNS needed). In the console project: turn the **Email** service on, set the display name (and logo/colour) in the **Брэнд** tab and wait for approval. Until approved, emails only reach your own registered address (`BRAND_PENDING`). Keep the balance topped up (`INSUFFICIENT_BALANCE` = the email stays `failed` in the order's email list until you retry it).
- [ ] Emails are fixed Verify.MN templates: confirmation = `receipt.payment` (items, shipping, total), `order.shipped`, `order.delivered`, `payment.refunded`. No tracking number, address or product images, and no admin alert emails: refunds needed, amount mismatches, failed invoices, low stock and failed emails show on the admin dashboard, so check it daily.
- [ ] `sent` in the email list means Verify.MN accepted it (202 QUEUED), not that it was delivered. Send yourself a real order through to confirm.
- [ ] Neon Auth: add the domain to trusted domains; Google OAuth credentials if you want Google sign-in (the button exists on the sign-in page).

**Hosting (Netlify)**
- [ ] Connect the GitHub repo to a Netlify site. Build settings come from `netlify.toml`. If a Vercel project is also connected to the repo, disconnect it (`vercel.json` is only kept so Vercel remains possible).
- [ ] Set variables in the Netlify UI, not in `netlify.toml` (values there never reach functions at runtime). Each needs the **Builds** and **Functions** scopes.
- [ ] If a build fails with `Secrets scanning found ... instance(s)` for a plain-value or public setting (`VERIFY_MN_MODE`, `STYLIST_MODE`, `NEXT_PUBLIC_APP_URL`, ...): those are not secrets. Their values (`mock`, `live`, the site URL) are meant to appear in the build output (sitemap, robots, HTML, client JS). They are listed in `SECRETS_SCAN_OMIT_KEYS` in `netlify.toml`; add any new non-secret setting there. Never add real secrets to that list, and never "fix" the failure by hiding or editing `.env.example` (it holds placeholders only).
- [ ] Tick "Contains secret values" only for real secrets (database URLs, cookie secret, API keys, callback secret, `CRON_SECRET`). Never for `NEXT_PUBLIC_*`: those are meant to be in the built site and secret scanning would fail the build.
- [ ] Production needs every variable `npm run preflight` asks for. A production deploy with mock mode or missing keys fails the build on purpose; deploy previews allow mock mode.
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
- [ ] **Legal pages reviewed by a lawyer.** `/legal/*` are drafts; fill every `[bracket]` (your name, registration number, address, retention periods, return window) and remove the draft notice (`LEGAL_DRAFT_NOTICE` in `src/lib/legal.ts`).
- [ ] Company details in the footer/emails if you want them there.

## 2. Soon after launch

- [ ] Error monitoring (none yet: Netlify function logs only). Digest codes shown on the error pages match the server logs.
- [ ] Content-Security-Policy header (basic security headers are set in `next.config.ts`; CSP needs nonces because of Fingerprint, ImageKit and the video player).
- [ ] Look at the admin dashboard daily at first: failed emails, orders stuck in `paid_needs_refund`, `result_unknown` receipts.
- [ ] Standard shipping 6,000₮ may not cover furniture delivery costs; revisit after a few real deliveries.

## 3. Verified in this repository

- Unit and database tests run in CI against a throwaway Postgres (payments, refunds, stock races, callback replay, email outbox).
- Browser tests (`npm run test:e2e`) run locally against the dev database; CI does not run them.
- Never verified: real Verify.MN (QPay is verified with a real 100₮ payment, email and callbacks are not), a real Fingerprint browser session, real OpenAI answers.
