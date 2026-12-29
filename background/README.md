# PakCheck AI optional article worker

The GitHub Pages app uses this HTTPS worker for public listings and supported article links. Background phrase searching is opt-in. The worker uses fetch, Web Crypto, a D1-compatible SQL binding named `DB` and `ctx.waitUntil`. The static build has a separate lifecycle. Hosting its files alone does not create a worker.

## Accounts and owner administration

This service also serves optional membership at the account origin. Apply both SQL migrations in order on the same D1 binding. Serve the member app and API together behind the supported Sites authentication boundary. The public GitHub Pages app remains a free checker and links to the separate member origin. The owner dashboard is at `/?panel=admin`.

**Deployment boundary.** The host must strip untrusted identity headers and supply a stable authenticated visitor ID in `oai-authenticated-user-id`. Never expose an unprotected worker with this header trusted directly from the internet. On a different host, replace that boundary with a validated server-side authentication integration before enabling accounts. Do not accept identity, plan or role in the client body. Set the hosted origin in `web/portal.mjs`, the allowed public site in `worker/members.mjs` and the other URL and CSP settings when forking. The static preview alone cannot perform account management.

**Private owner enrollment.** For a new instance generate a long random, single-use invitation with a secure password manager. Compute the lowercase hexadecimal SHA-256 digest of the UTF-8 text `pakcheck/owner/v1/` followed immediately by the trimmed invitation. Store the digest in the server secret `PAKCHECK_OWNER_DIGEST`. Do not store the plaintext invitation in source, logs, a command line, a query string or a client variable. After enrollment a unique database row prevents a second claim. Existing owner access depends on the original sign-in identity and production database. Preserve both on upgrades. Rotating an invitation cannot take over an assigned dashboard.

| Endpoint | Access and purpose |
| --- | --- |
| GET /api/pakcheck/offer | Public offer title, amount in PKR and optional contact |
| GET /api/pakcheck/account | Sign-in state and the signed-in visitor's profile and summaries |
| POST /api/pakcheck/account | Same-origin JSON with the X-PakCheck header set to dashboard. The server authorizes every action. |

Account actions include join, profile, claim, redeem, request, cancelRequest, defaults, summary, removeSummary and close. Owner actions include dashboard, issue, revoke, resolve, offer, pause, restore and end. See `scripts/test-members.mjs` for request and response examples using test identities and an in-memory database. Never run the test fixtures against production. Responses are marked private and no-store. The application service worker excludes the account and sign-in endpoints. Summary records are member-supplied, so they cannot certify the authenticity of a report.

**Maintenance.** Back up the database privately before migrations. Preserve `pc_management`, activation history and redeemed code state. Run the automated checks before updates and test with a separate staging instance and its own invitation. Switch back to the prior known-good app version on a failed release. Keep membership tables in place and do not restore an old list of unclaimed codes. After recovery, reconcile unused codes and memberships before issuing new codes. No payment provider or OpenAI API key is required.

## Run the checks

Use Node 24. In this directory run `npm ci`, `npm test`, then `npm run build`. Tests use an in-memory SQLite database and isolated network fixtures. The built server calls real external providers. No user file or production credential is needed.

## Deploy your own service

1. Choose a worker host with the bindings above and create an empty D1 database. Apply `drizzle/0000_search.sql` followed by `drizzle/0001_members.sql` once. Ensure foreign keys are enforced. Bind this database as `DB` to the worker.
2. In `worker/index.js`, set `at` to your HTTPS website origin without a path and `home` to your site URL. Build and publish `dist/index.js` as a module worker. The optional ASSETS binding serves existing site assets outside the API path. Without it, other paths redirect to the configured website.
3. Visit the worker path `/api/pakcheck/v1` and verify that the response contains `"available":true`. Update the client URL and Content Security Policy as described in the parent README. Build and host the web app over HTTPS. Test with a public sample before enabling it for other users.
4. Monitor request limits, error counts, CPU and storage. Keep request and response bodies out of logs. For a larger installation, implement independent scheduled deletion, stronger admission controls, a durable work queue and a cost limit before increasing traffic. The member service uses the trusted host for authentication and has no automatic billing. Use separate origins for projects with different trust levels.

## Protocol and retention

GET returns capabilities. POST uses a JSON object in a text/plain body. Always use HTTPS. Each job uses a new 32-byte random secret encoded as 64 lowercase hex characters. Treat it as a private bearer credential and never put it in a URL, shared report or log. Every request contains `secret` and `action`.

- `start` accepts `batches`, one to six arrays of five-word search phrases. The maximum request length is 48,000 bytes for ordinary length-delimited requests, with additional query limits. A new task returns HTTP 202. Submitting the same key for an active task returns the original acceptance.
- `status` gives completed request count, total, elapsed time and completion state. Timeouts or errors can leave coverage incomplete. A finished request can include an API error.
- `results` retrieves the available replies. Each identifies the provider by route and the zero-based batch by part. Unavailable requests are handled on the client. Results are private and must not be cached in a shared proxy.
- `remove` deletes the job and its stored replies. Unknown and expired jobs return HTTP 404 on status and results. HTTP 429 signals a rate limit.

The service receives phrases in memory and sends them to public article indexes. Those operators may log their requests. It persists job counters, expiry, a job identifier derived from the key, short-lived rate buckets and encrypted candidate answers. It does not save the original file or key. The server processes requests in plaintext over a TLS connection. Encryption at rest does not hide requests from a running server. Replies expire after 24 hours and the client requests deletion after retrieval. Expired rows are purged in batches when later jobs start. Rate limits and response size caps apply. The worker operates for a short window after the request. It cannot finish an arbitrary thesis while the device is off.

## Publisher endpoint

The browser sends HTTPS POST requests containing JSON with a text/plain content type to `/api/pakcheck/press`. The catalog action accepts a registered key and an optional subject from the shared, fixed vocabulary. The publisher may learn this subject. A subject can trigger a public archive search or an approved topical listing. The article action accepts only known HTTPS hosts and validated publication paths. Banuri's descriptive Bayyinat links can resolve once to a permanent article ID on the same host. The Al-Ikhlas route accepts only a bounded numeric ID. Private query strings, arbitrary hosts, credentials and other redirects are rejected. Other parts of the application can send document phrases as explained in the interface.

The service returns parsed public text or an unavailable status. Headings and search results are discovery aids only. The browser ranks candidates, requests matching pages and computes overlap. A four-minute in-memory cache stores public listings and parsed pages. Rate limits and deadlines can lead to partial searches. No private submission repository is used for this endpoint.

Keep `worker/lib/press-list.mjs` identical to `web/press-list.mjs`. Before adding a publication, check access conditions and robots directives. Add a strict host and path rule and an article-body selector, then verify a positive case and a missing-body case. Never append raw user text to a publisher URL.

The client can create up to three independent jobs per submission. Each can handle six groups. The website keeps the access tokens in encrypted browser storage. Accepted searches can continue for about 30 seconds after the browser closes. Returning to the original browser collects available replies and resumes remaining work locally. The server does not produce a complete report while the tab is closed. Public listings are grouped in batches of at most three and charged to the rate limit individually.

### Refresh the source index

Use only approved public pages. Place paired UTF-8 files named `name.url` and `name.html` outside the public site. The optional journal input directory accepts JSON objects with a supported journal article URL in `url`, a `title`, an array of `authors`, `year` and the published main body in `text`. Check publisher terms and omit abstracts, correspondence, references and repeated page furniture. Separate the new English and Urdu material into different input folders. Keep independent copies of prior indexes and do not overwrite an existing edition unless you have its full input set.

```sh
node scripts/press-index.mjs /path/to/english /tmp/pk-en.bin 2026-12-28 /path/to/journals
node scripts/press-index.mjs /path/to/urdu /tmp/pk-ur.bin 2026-12-28
```

Review URL, source and match counts before placing approved output in `web/assets`. Preserve `pk-press.bin` as the original 1,019-page index. Use unique canonical URLs across editions and update release tests to reflect validated additions. Only metadata and fingerprints are distributed. Keep publisher bodies and document files private.
