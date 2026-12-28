# PakCheck AI

**Academic Integrity. Authentic Research.**

PakCheck AI compares English and Urdu documents with available sources. Download a similarity report to review text matches and a separate AI writing report to examine patterns in eligible English prose.

[Open the website](https://fazalurrehman786.github.io/PakCheck-AI/) · [Second website](https://pakcheck-ai.fazal-ur-reh-4234.chatgpt.site/) · [Android downloads](https://github.com/FazalurRehman786/PakCheck-AI/releases)

## Website 1.16

Choose one paper to begin searching. You do not need to supply a reference abstract, title or DOI. Open a numbered source on the results page to read the two passages side by side. Select **Download similarity PDF** for the full report with the highlighted submission, linked sources and search coverage.

- PakCheck sends overlapping five-word queries to [NCBI PubMed Central](https://pmc.ncbi.nlm.nih.gov/tools/developers/), [Europe PMC](https://europepmc.org/RestfulWebService) and [PLOS](https://api.plos.org/). Other providers receive selected terms. A successful search can return zero candidate articles.
- The online journal checks compare article body text, excluding records containing only abstracts, descriptions or index snippets. An identical passage found through more than one database counts once in the overall score. An optional comparison against a pasted post is labeled separately.
- NCBI retrieval allows up to 48 article IDs per document. Europe PMC and PLOS also have result limits. Long articles may be shortened. Access rules, language, search ranking, connection failures and API limits affect coverage. PakCheck has no access to Turnitin's private submission database. Its similarity scores are independent.
- Citation and quotation groups reflect nearby markers and require review. For large papers, wait for the final report. An early PDF may contain only partial results.

## Optional OpenAI source search

Use the website for this update. When the owner has connected an OpenAI key, **Search with OpenAI first** appears above the upload control. It applies to one file. Choosing it authorizes PakCheck to send up to three short excerpts to OpenAI and allows queries to reach search providers. The file itself stays on the device for this step. Excerpts can reveal confidential information. Use only writing you are authorized to share. Standard online searches have their own disclosure on the upload screen.

The application samples writing across the file after the selected bibliography exclusion and basic identifier filtering. It looks for candidate URLs using one multilingual web search and continues with the standard comparison engine. A supported article URL can trigger a publication lookup, a DOI or PubMed Central identifier check, or retrieval from a supported Wikimedia project. You can review other returned links separately. Link titles, generated prose and translations do not contribute words to the score.

The existing engine still runs if the key is absent or rejected, an API request times out, quota runs out or no usable source is found. The report lists the search method. The shared maximum is 20 OpenAI attempts per day, resetting at midnight in Pakistan. Standard online checks remain subject to connectivity and publisher access.

Text segmentation also handles several scripts that do not normally put spaces between words when the browser supports Unicode word segmentation. No claim of comprehensive coverage, translation detection or equal accuracy across languages is made. The separate experimental English AI-writing screen is unchanged.

## Newspapers, madrasas and Urdu publications

Upload an English, Urdu or mixed-language document. PakCheck selects the relevant publisher lists automatically. For an older article or fatwa, open **Newspapers, madrasas and Urdu publications** and paste up to ten public article links, one per line, before uploading. The expandable directory lists the supported publishers. To check a different site, paste its link and text in the website comparison panel. Pasted text is labelled as supplied material.

The web release supports direct article links from 51 publishers, including the following groups.

- **12 Pakistani English outlets** include Dawn, The Express Tribune, The News International, The Nation, Business Recorder, Geo News, Pakistan Today, Daily Times, Pakistan Observer, APP, Daily Pakistan English and ARY News.
- **11 Pakistani Urdu outlets** include Daily Jang, Express Urdu, Dawn News Urdu, Geo Urdu, Daily Pakistan, Dunya News Urdu, Aaj, Radio Pakistan Urdu, UrduPoint, ARY News Urdu and Mashriq TV.
- **18 religious and educational sources** include Banuri Town Fatawa and Bayyinat, Jamia Farooqia, Darul Ifta Al-Ikhlas, Al Mufti Online, Darul Ifta Ahle Sunnat, Minhaj, Urdu Fatwa, Mohaddis, Sistani, Al-Shia Urdu, WikiShia Urdu, Al-Sharia, Darul Uloom Deoband Urdu Articles and Jamia Akkalkuwa. They represent a selection of publishers across traditions. The app does not classify an author’s beliefs.
- **10 Indian and international Urdu sources** include Inquilab, The Wire Urdu, Siasat Daily, Baseerat Online, VOA Urdu, Urdu News, Independent Urdu, Islam Times, BBC Urdu and DW Urdu.

The 28 December 2026 index contains fingerprints of 1,019 public pages including 93 from Banuri and 57 from Jang. The browser uses the index and available publisher listings to rank articles. Ten sites support additional subject lookups from a predefined list. Public URLs and a matching subject, when available, go to the search service. Journal checks and other web providers can receive actual phrases as explained on the upload page.

The publisher pass has a time budget and attempts at most 36 candidate article bodies per check. It compares retrieved text and reports unavailable pages, partial coverage and listings separately. Names, titles, links and fingerprint hits alone contribute zero matching words. Access restrictions, missing archive pages, changes to sites and slow responses can reduce coverage. The directory does not represent every madrasa, website, tradition, back issue or social post. Saved reports keep their original results. Upload a file again for a fresh search.

### Live access and indexed matches

During a test on 28 December, the hosted service could retrieve a sample article from 48 of the 51 publishers. The three unavailable publishers were Dawn in English, Business Recorder and the English Associated Press of Pakistan. The app can verify exact text from 51 previously retrieved articles from those three outlets. It checks SHA-256 fingerprints of ten consecutive normalized words. The report explicitly identifies indexed wording, which omits original capitalization and punctuation. This fallback cannot assess new or unindexed pages. A live article takes priority when available.

The controlled test used one 17-word excerpt from a previously indexed article per publisher. With those articles accessible locally, the checker recovered all 51 source links in four batches. This checks retrieval of known passages. It does not measure accuracy across the web, AI detection accuracy or the percentage of any publisher’s archive covered.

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
- This repository distributes PakCheck AI builds and [third-party notices](THIRD_PARTY_NOTICES.txt). The [editable web and search service source](https://github.com/FazalurRehman786/PakCheck-AI/releases/tag/v1.16.0) is in the named ZIP under Assets.

Powered by Fazal ur Rehman  
© 2026 Fazal ur Rehman
