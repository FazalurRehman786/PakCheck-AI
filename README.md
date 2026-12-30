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

## Report editor

Use /admin#reports with the designated Google account. Site-wide defaults apply when either PDF is downloaded. One report stores just the differences under its PKC submission ID. Load a completed local check or enter its exact ID. The preview in these modes is a sample. Review and save the draft, then download the report again. The previous four saved revisions can be restored. Only an authorized owner can change settings. The editor does not grant access to the checker.

For an existing PakCheck PDF, choose Edit downloaded PDF. Only the submission ID is sent to retrieve settings. The PDF stays in this browser. Download updated PDF produces a separate file. Earlier 1.18 reports use overlays and the original text can still be extracted. This is not a redaction tool. The new layout preserves the measured results, evidence, verification data and uploaded pages. Word copies of the manuscript are unaffected.

The Netlify store pakcheck-reports holds the default design and per-ID overrides, including supplied logos and cover text. Do not enter confidential notes. It is independent of check storage. A cancelled check retains its saved original until its original expiry time or explicit deletion. Unsaved checks require a fresh upload after cancellation. The checker patch is tied to the hash-verified release in orig/. Recheck the build anchors and run npm test before changing upstream versions.

## Report views and PDF examples

The protected checker has separate Similarity and AI writing views. Both use the measurements stored with the check. The AI view is available when screening is complete. Cyan marks flagged text. Selecting an inconclusive or low-signal passage temporarily locates it in amber or grey. For Word documents the passage view uses extracted text. The original Word download is unchanged.

Both PDF exports include clickable sections and the submitted paper when available. The similarity report groups matches, ranks sources and shows comparisons, coverage and integrity flags. Side-by-side excerpts are limited to the evidence retained by the checker. AI results refer only to the eligible English prose. No score is shown if the model cannot give a result. This is an independent screening tool.

The editor previews every page. The build creates two labelled examples with a fictional exercise and local comparison texts. These examples are independent of customer checks and contain no account information. The report logo comes from the admin settings. Standard unrotated manuscript pages get additional space outside the original sheet for branded headers and footers. Rotated and specially cropped originals retain their existing dimensions. An older file can be restyled, but the new analysis pages require a fresh download from the saved check.
