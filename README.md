# PakCheck AI

**Academic Integrity. Authentic Research.**

PakCheck AI compares English and Urdu documents with available sources. Download a similarity report to review text matches and a separate AI writing report to examine patterns in eligible English prose.

[Open the website](https://fazalurrehman786.github.io/PakCheck-AI/) · [Second website](https://pakcheck-ai.fazal-ur-reh-4234.chatgpt.site/) · [Android downloads](https://github.com/FazalurRehman786/PakCheck-AI/releases)

## Website 1.14

Choose one paper to begin searching. You do not need to supply a reference abstract, title or DOI. Open a numbered source on the results page to read the two passages side by side. Select **Download similarity PDF** for the full report with the highlighted submission, linked sources and search coverage.

- PakCheck sends overlapping five-word queries to [NCBI PubMed Central](https://pmc.ncbi.nlm.nih.gov/tools/developers/), [Europe PMC](https://europepmc.org/RestfulWebService) and [PLOS](https://api.plos.org/). Other providers receive selected terms. A successful search can return zero candidate articles.
- The online journal checks compare article body text, excluding records containing only abstracts, descriptions or index snippets. An identical passage found through more than one database counts once in the overall score. An optional comparison against a pasted post is labeled separately.
- NCBI retrieval allows up to 48 article IDs per document. Europe PMC and PLOS also have result limits. Long articles may be shortened. Access rules, language, search ranking, connection failures and API limits affect coverage. PakCheck has no access to Turnitin's private submission database. Its similarity scores are independent.
- Citation and quotation groups reflect nearby markers and require review. For large papers, wait for the final report. An early PDF may contain only partial results.

## Pakistani newspapers and Urdu websites

Choose an Urdu file to start the search. For a specific article, open **Pakistani newspapers and Urdu websites** before choosing the document. Paste up to ten direct public article URLs, one per line, without query parameters. You can also leave this field empty. After the check, expand **Urdu press** and **Search coverage** to see the publishers reached and any failed retrievals.

Supported direct article routes include Daily Jang, Express Urdu, Dawn News Urdu, Geo Urdu, Daily Pakistan, Dunya News Urdu, Aaj News Urdu, Radio Pakistan Urdu, UrduPoint, ARY News Urdu and Mashriq TV. Other Urdu services, including Hum Sab, APP Urdu, WE News and Daily Ausaf, use public search endpoints where available.

PakCheck looks for candidate links using a compact index of 256 articles, including 57 Daily Jang pages, and accessible publisher feeds and listings. Jang sections include national news, international news, health, special reports, Iqra, editorials, literature, Sunday magazine, science, analysis and Islam. Geo uses indexed articles and direct links. A candidate must yield article text to contribute a match. The press service receives publisher names and public article URLs. The app compares article text with the document in the browser.

**Coverage limits** — The index is a snapshot. Live listings change. Older articles, e-paper scans, private material, changed page formats and inaccessible or paywalled stories can be missed. A report covers the sources it lists. Only matching text from retrieved bodies counts. A failure to find a match does not establish originality.

## Saved checks and background searches

1. Choose **Save on this device** before selecting the document. The default is seven days. You can choose 24 hours, 30 days or Off. PakCheck encrypts the original, progress and results in this browser. Another person using this browser profile can open them. On a shared device, choose Off.
2. For a brief server search while the site is closed, select **Keep article searches running when I leave** for that upload. This sends up to six groups of overlapping phrases to PakCheck’s server for public article searches. They can reveal your writing. The original document and its images stay on the device.
3. Wait for **Background search accepted**. You can close the tab or turn the phone off. The server can work for up to about 30 seconds. Encrypted server results expire after 24 hours. Reopen the website online in the same browser for the remaining searches, comparison and report generation. Unanswered requests may be retried. This option requires local saving.
4. In **Saved checks**, select **Resume** for an interrupted check or **Open** for a completed one. Use **Original** for the unchanged file, **Similarity PDF** or **AI PDF** for separate reports, or **Delete** and **Confirm delete** to remove an entry.

Saved checks use local browser storage and can be lost if you clear it, switch profiles, use private browsing or run out of space. Expired checks are removed when the site next refreshes the history. Download important reports separately.

## Document logos

PakCheck keeps its own branding on report pages. PDF highlights avoid detected embedded image regions. The Word download keeps embedded media and page headers and footers. Word-to-PDF rendering uses lossless page images, but fonts, special drawing objects and page breaks can differ. For precise pagination and letterheads, export a searchable PDF in Word and check that PDF.

## Android 10 and later

The Android pre-release is still version 1.11.0. Use the website for saved checks and background searches.

1. Open **Android downloads** and select the version you need.
2. Under **Assets**, choose the file ending in **.apk**. GitHub’s automatic source archives contain the files in this distribution repository.
3. Open the APK on your Android device. Version 1.11.0 is a pre-release signed with the PakCheck AI test certificate. The app package is `com.fazalurrehman.pakcheckai`. Installation on physical Android devices is still being evaluated.

## Check a paper

Choose **Exclude bibliography** before selecting a paper to leave recognized reference lists out of similarity searches. Choose a searchable PDF for stable pagination or a DOCX for editable highlighted copies. Other supported inputs include TXT, ODT and RTF. The interface and report labels are in English.

**Privacy** — Selecting a document while online sends overlapping text phrases and selected search terms or links to external search providers. Together, queries may reveal much of the paper. Providers may log them. Only select documents you have permission to share. For a local comparison, open the installed app offline before selecting your file. Online coverage will be unavailable.

## Interpret the reports

- Similarity highlights matching wording. Review each passage and its citation before drawing conclusions. Coverage depends on reachable public services and local collections. The report lists the services that responded.
- English AI screening is experimental. It requires at least 300 eligible words. Both missed detections and false alarms occur. A flagged share describes screened passages and cannot prove authorship. Urdu AI scores are withheld.
- To compare a specific public Facebook post, supply its address and text in the optional comparison panel. The app identifies pasted material separately and cannot independently authenticate it.
- This repository distributes PakCheck AI builds and [third-party notices](THIRD_PARTY_NOTICES.txt). The [editable web and search service source](https://github.com/FazalurRehman786/PakCheck-AI/releases/tag/v1.14.0) is in the named ZIP under Assets.

Powered by Fazal ur Rehman  
© 2026 Fazal ur Rehman
