# PakCheck AI

**Academic Integrity. Authentic Research.**

PakCheck AI compares English and Urdu documents with available sources. Download a similarity report to review text matches and a separate AI writing report to examine patterns in eligible English prose.

[Open the website](https://fazalurrehman786.github.io/PakCheck-AI/) · [Android downloads](https://github.com/FazalurRehman786/PakCheck-AI/releases)

## Website 1.12

Choose one paper to begin searching. You do not need to supply a reference abstract, title or DOI. Open a numbered source on the results page to read the two passages side by side. Select **Download similarity PDF** for the full report with the highlighted submission, linked sources and search coverage.

- PakCheck sends overlapping five-word queries to [NCBI PubMed Central](https://pmc.ncbi.nlm.nih.gov/tools/developers/), [Europe PMC](https://europepmc.org/RestfulWebService) and [PLOS](https://api.plos.org/). Other providers receive selected terms. A successful search can return zero candidate articles.
- The online journal checks compare article body text, excluding records containing only abstracts, descriptions or index snippets. An identical passage found through more than one database counts once in the overall score. An optional comparison against a pasted post is labeled separately.
- NCBI retrieval allows up to 48 article IDs per document. Europe PMC and PLOS also have result limits. Long articles may be shortened. Access rules, language, search ranking, connection failures and API limits affect coverage. PakCheck has no access to Turnitin's private submission database. Its similarity scores are independent.
- Citation and quotation groups reflect nearby markers and require review. For large papers, wait for the final report. An early PDF may contain only partial results.

## Android 10 and later

The Android pre-release is still version 1.11.0. Use the website for the new article search.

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
- This repository distributes PakCheck AI builds and [third-party notices](THIRD_PARTY_NOTICES.txt). The full development project is separate.

Powered by Fazal ur Rehman  
© 2026 Fazal ur Rehman
