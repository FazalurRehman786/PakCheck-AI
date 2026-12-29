# PakCheck Pro

This is the Google sign-in edition of PakCheck AI for Netlify. The checker and its JavaScript are served by a function after a server-side membership check. Public pages include /membership, /redeem and /admin. Administration uses a verified Google account, an exact normalized email match and a permanent identity binding. The administrator also needs a subscription or a code to check documents.

## Hosting

Use Node 24, npm ci and npm run build. The production branch for this edition is pakcheck-pro. Netlify publishes public/ and includes private/ only in the portal function. Enable Netlify Identity with open registration, confirmed email addresses and Google as an external provider. Netlify Blobs stores a private SQLite ledger and a separate search index using strong reads and conditional writes. Schema files in drizzle/ are applied when the store is initialized. The Postgres adapter is an optional migration target for larger deployments. Check login, a single-use code and a Pro check before switching old links.

## Accounts

Sign in at /admin with the designated Google account. Use Generate one code and copy the WhatsApp message before leaving. Only the last four characters and a digest are retained. A code lasts one calendar month from redemption, with no card or automatic renewal. The dashboard shows subscriptions, expiry and code use. Revocation applies only to unused codes. Check volume has no monthly quota. The original per-document, background processing and abuse protections still apply.

## Subscription setup

Use a separate Netlify project and sandbox for payment testing. Keep payment keys in server runtime secrets. Set STRIPE_MODE, STRIPE_SECRET_KEY, STRIPE_PRICE_ID and STRIPE_WEBHOOK_SECRET to enable the integration in the correct environment. The URL variable comes from Netlify. Configure a licensed USD 10 monthly price and Stripe customer portal. Enable checkout.session.completed, checkout.session.expired, customer.subscription.created, customer.subscription.updated, customer.subscription.deleted, customer.subscription.paused, customer.subscription.resumed, invoice.paid and invoice.payment_failed at /api/stripe/webhook. Verify webhook signatures and confirm renewals and cancellation in sandbox before enabling live billing.

## Local tests

Provide TEST_OWNER_EMAIL with the configured admin email only for the local test process. Run npm test. Tests use an isolated in-memory database, a local Postgres engine and mock billing data. No production user or Stripe charge is created.
