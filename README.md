# PakCheck AI web source 1.19.0

[Use the live website](https://fazalurrehman786.github.io/PakCheck-AI/) · [Project on GitHub](https://github.com/FazalurRehman786/PakCheck-AI)

Powered by Fazal ur Rehman  
© 2026 Fazal ur Rehman

## Use the checker

1. Choose Online or Offline before uploading. Select **Exclude bibliography** if needed.
2. Choose an English or Urdu PDF, DOCX, TXT, RTF or ODT document. The search begins when you select it. An online check sends overlapping short phrases, terms and public identifiers to third-party search providers. Together these queries can disclose much of the text. They may be logged by providers. Only use files you have permission to share.
3. Wait for the completed comparison. Look at **Search coverage** to see the services that responded and how many article bodies were available. Open a numbered source to read matching passages side by side. Individual source percentages can overlap.
4. Choose **Download similarity PDF** or **Download AI PDF**. To preserve an original print layout, upload a searchable PDF. Word page rendering can differ according to fonts and layout. Use the marked Word copy when you need the original DOCX structure. English AI screening is experimental. It needs at least 300 eligible words in continuous passages of at least 160 words each. No Urdu AI percentage is issued.

## Instructor workspace 1.19

Use **Upload file**, **Paste text** or **Compare files**. No payment or account is required to check a document. The original and both reports are saved in this browser by default for seven days. Change **Save on device** to 24 hours, 30 days or Off before submitting. Open **Saved reports** to search by file name. Open a report to use the numbered source panel or use the three-dot menu to download, recover the original or delete the entry. On a phone, the menu is at the top left. The new interface is available on the web and in the installable web app. The older Android APK has a separate release history.

### Offline

1. Open the website online in your usual browser. Select **Offline access**. Wait for the file check and select **Prepare offline access** if anything is missing. Keep approximately 35 MB free for the app, plus working space for documents. Save or install the site from the browser menu.
2. Wait for the complete file count. Return to the same address on this device. Select **Offline** before choosing your paper. The offline choice remains in this browser until changed. An automatic fallback is also used if the browser reports no connection.
3. **Upload file** and **Paste text** use the local indexes when offline. To measure overlap with one specific document, choose **Compare files**, select the reference first, then the submission. This mode compares only those two texts, even online.
4. Download local reports as usual. Local storage and the offline pack are browser-specific. Browsers can evict stored data. Check readiness again after clearing data, changing browsers or updating. Internet searches, account actions, optional cloud summaries and background searches require a connection.

### Member access

[Create an account](https://pakcheck-ai.fazal-ur-reh-4234.chatgpt.site/?panel=signup) on the member site, continue with ChatGPT, choose a display name and review the account terms. Use **Redeem code** to request a code or apply a code already received. Send a contact address only if you want the owner to follow up. Never send passwords, payment PINs, private documents or the owner invitation in a contact request.

The initial Pro offer is PKR 2,000 for 30 days. The owner handles payments independently and can change the public offer. There is no automatic charge. Each monthly code can be redeemed once within 30 days of issue. A renewal adds 30 days to the remaining active time. Subscribers can opt in to saving up to 100 summaries, export activity to CSV and save default bibliography and retention preferences. To use these features, check the document on the signed-in member site. The free site's local history does not transfer between addresses. The service does not sync original documents or report pages.

### Owner access

Open the [owner setup and dashboard](https://pakcheck-ai.fazal-ur-reh-4234.chatgpt.site/?panel=admin) using the account you intend to keep. Complete signup, then **Activate owner access** with the private invitation delivered separately. It works once. Store your account recovery information securely. There is no default administrator password or public owner recovery endpoint.

1. Under **Offer settings**, publish a business contact or short payment instructions and confirm the displayed monthly price. This text is public.
2. Review activation requests. Confirm payment independently. Use **Generate codes** to issue between 1 and 25 codes. Copy them immediately, then send one privately to each approved member. Only the last four characters remain visible. Revoke unused lost codes.
3. Use the member list to pause access, restore access or end a plan. The dashboard also lists activity, pending requests, unused and redeemed codes and a count of running background jobs. It does not open members' files or private summaries. Use the same signed-in account for all future visits.

### Verification on 29 December 2026

The automated suite passed 58 tests, including five offline and pair checks. The worker suite separately exercised 52 account endpoint assertions against isolated SQLite, including invitation handling, access restrictions, expiry, reuse, renewals, suspension and summary isolation. In browser checks the same Urdu paragraph in two files matched 20 of 20 words. The partial English example matched 18 of 26 words. Both were controlled workflow checks. They provide no estimate of accuracy on independent papers. The tests do not establish parity with a third-party database or human authorship.

Run the packaged offline tests against each built directory using `PAKCHECK_BUILD=/absolute/build/path node --test tests/offline.test.mjs`. These tests run the service worker with local build files, interrupt a download, check repair and disable the test transport to verify offline reads. A real phone's available storage and browser behavior can vary.

## Reviewing a paper

The original PDF or rendered Word pages appear alongside numbered sources. Select a source to jump to the matching text. On Word files this opens the corresponding text section. Choose **Page view** to return to the rendered file. Layout depends on available fonts. Text-only files use reading sections. Zoom and page navigation do not change the submitted document.

An early match overview can appear while live searches continue. Wait for the finished report before using a score. The separate similarity and AI downloads remain available under **Saved reports** in this browser. AI writing analysis runs locally and is experimental for eligible English prose. Urdu similarity is supported. No external AI key is needed.

## Publisher and journal coverage

The 28 December 2026 index contains 1,225 unique public pages and papers across 64 sources. It covers selected content and is not a complete archive. The source directory lists supported publications. **Publishers and article links** accepts up to ten supported direct links to help locate older material.

- 16 English news sources in Pakistan include Dawn, The Express Tribune, The News International, The Nation, Business Recorder, Geo News, Pakistan Today, Daily Times, Pakistan Observer, APP, Daily Pakistan English, ARY News, Aaj English, Radio Pakistan, Profit and ProPakistani.
- 18 Pakistani Urdu sources include Jang, Express Urdu, Dawn News Urdu, Geo Urdu, Daily Pakistan, Dunya News Urdu, Aaj, Radio Pakistan Urdu, UrduPoint, ARY News Urdu, Mashriq TV, WE News, HumSub, Jasarat, Daily Ausaf, Daily Qudrat, APP Urdu and IBC Urdu.
- 18 educational and religious sources include Banuri Town, Jamia Farooqia, Darul Ifta Ahle Sunnat, Minhaj, Sistani, Mohaddis, Al-Sharia and Darul Uloom Deoband.
- 10 Indian and international Urdu sources include The Wire Urdu, Inquilab, Siasat Daily, VOA Urdu, BBC Urdu and DW Urdu.
- The two local journal indexes include main-text fingerprints from 42 Pakistan Journal of Medical Sciences papers and three South Asian Studies papers from the University of the Punjab. They are limited to indexed papers. Wider journal searches use available public databases. No proprietary institutional collections are included.

The browser checks local fingerprints while the server retrieves groups of up to three public listings in parallel. It can attempt up to 36 article lookups. Publisher queries contain supported links, publisher IDs and optional preset subjects. Public academic and web services can receive actual phrases. A headline, DOI or abstract alone cannot increase similarity.

The index ranks likely articles. Where stored verification data is available, a match requires the SHA-256 digest of ten consecutive normalized words. Journal digests are sampled every five words and can miss short passages or their edges. Other articles require retrieved body text. A missing result does not establish originality. Check **Search coverage** in each report.

## Search checks on 28 December 2026

The test suite passed 53 browser-engine and storage checks plus worker checks for access, encryption, deletion, grouped listings and rejected requests. In an offline regression check, passages from all 13 newly indexed sources were located, matching 405 of 415 normalized words. Those passages came from the index. This checks lookup behavior and does not measure independent detection accuracy or live website availability.

A three-page sample PDF kept the same page dimensions, searchable headings and pixel-identical logo regions in the document pages of both exported reports. The browser tests included desktop and phone-sized windows, Word and PDF rendering, mixed Urdu and English, downloads and reopening saved reports. No claim of speed or coverage parity with a commercial product is made.

## Saved reports and background searches

1. Choose **Save on this device** before selecting the document. The default is seven days. You can choose 24 hours, 30 days or Off. PakCheck encrypts the original, progress and results in this browser. Another person using this browser profile can open them. On a shared device, choose Off.
2. For a brief server search while the site is closed, select **Continue when I leave** for that upload. This sends up to 18 groups of overlapping phrases to PakCheck’s server for public article searches. They can reveal your writing. The original document and its images stay on the device.
3. Wait for the message **You can leave now**. You can close the tab or turn the phone off. The server can work for up to about 30 seconds. Encrypted server results expire after 24 hours. Reopen the same website online in the same browser for the remaining searches, comparison and report generation. Unanswered requests may be retried. This option requires local saving.
4. In **Saved reports**, select **Resume** for an interrupted check or **Open** for a completed one. Use **Original** for the unchanged file, **Similarity PDF** or **AI PDF** for separate reports, or **Delete** and **Confirm delete** to remove an entry.

An unfinished saved search can resume on return to the online inbox. Server work requires the optional setting. Saved reports use local browser storage and can be lost if you clear it, switch profiles, use private browsing or run out of space. Expired checks are removed when the site next refreshes the history. Download important reports separately.

## Document logos

PakCheck keeps its own branding on report pages. PDF highlights avoid detected embedded image regions. The Word download keeps embedded media and page headers and footers. Word-to-PDF rendering uses lossless page images, but fonts, special drawing objects and page breaks can differ. For precise pagination and letterheads, export a searchable PDF in Word and check that PDF.

## What is included

This is the editable code for the GitHub Pages website and its optional search service. It includes the browser worker, matching and reporting code, local model, OCR resources, third-party credits, build scripts and focused tests. It excludes Android binaries, server administration, production secrets and user submissions. Only the website uses this release. The separate Android pre-release remains at 1.11.0.

- `web/instructor.mjs` coordinates file extraction, online searches, progress and downloads. `web/full-text.mjs` plans overlapping five-word windows. Distinctive windows go first. Long inputs can take considerable time. Offline mode only uses the small bundled collections.
- `web/article-search.mjs` searches PubMed Central article bodies via NCBI ESearch, downloads JATS XML via EFetch and checks identifiers and licences. Up to 48 NCBI article IDs can be requested per document. The browser limits response sizes, request frequency and text length. The NCBI adapter filters front matter, captions, tables, notes and references. The PLOS and Europe PMC routes are separate. API failures and result limits can leave sources unchecked.
- `web/academic.mjs`, `web/world.mjs` and `web/public-web.mjs` retrieve additional candidates. The instructor workflow discards records containing only an abstract, description or search snippet before comparison. A pasted post is explicitly identified as user-supplied. There is no access to private Facebook content or Turnitin's student database.
- `web/engine.mjs` and `web/urdu-match.mjs` compare normalized words and Urdu spacing. The overall score counts matching eligible words once. The four citation groups are estimates from local punctuation and citation patterns. The result does not establish plagiarism. This build does not claim universal web coverage or cross-language translation matching.
- `web/review.mjs` and `web/download-pdf.mjs` generate the viewer and reports. `web/assets/urdu-open.bin` contains only the 987 Urdu encyclopedia leads for this web build. The older abstract archives referenced in historical credits are excluded from this distribution.

## Run and rebuild

Use Python 3.11 or newer, Node.js 22 or newer and esbuild 0.28.2. No package installation is needed to serve the editable web folder. In this folder run the following command.

```sh
python -m http.server 8040 --bind 127.0.0.1 --directory web
```

Visit http://127.0.0.1:8040/ in a current browser. On Windows, use `py` if the `python` command is missing. To run the included tests use the command below.

```sh
node --test tests/*.test.mjs
```

Install esbuild 0.28.2 on PATH before building. Create an empty destination and run the following commands. The scripts target the official PakCheck repository and Android download. Update those links in `tools/build_pages.py` for another deployment.

```sh
npm install --global esbuild@0.28.2
python tools/build_pages.py dist
```

The flat `dist` folder is suitable for HTTPS static hosting. Keep the credits in THIRD_PARTY_NOTICES.txt when publishing. Never add credentials, private papers or account files to the public directory. Use a fresh destination for each build.

## Optional server

See [the search service guide](background/README.md) for its API, storage and separate deployment. Locally hosted or forked copies can perform the normal checks directly. Their origins are outside the hosted background service’s allowlist. In a fork, set your own server URL in `web/background.mjs` and `web/press-search.mjs` and the connect-src in `web/index.html`, and update the allowed origin in the worker before building.
