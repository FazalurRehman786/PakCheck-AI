# Third-party notices

PakCheck AI original application code and branding are supplied to Fazal ur Rehman as editable source. Third-party components retain their upstream terms.

- fflate 0.8.2 and node-qrcode 1.5.4 are MIT-licensed.
- PDF.js 4.10.38 and Tesseract.js 6.0.1 are Apache 2.0-licensed.
- Tesseract model data are distributed under Apache 2.0. OCR English data are from the published npm package @tesseract.js-data/eng and Urdu data are from tessdata_fast.
- Noto Nastaliq Urdu is provided under the SIL Open Font License. The user can use a locally licensed Jameel Noori Nastaleeq font for the web and PDF renderer. PakCheck distributes Noto Nastaliq Urdu.
- The optional Sentence Transformers model is Apache 2.0. Its model files are retrieved from the official repository by the install script and are excluded from the default download.
- The bundled open-source records have their own source licenses. See `docs/MODELS_AND_SOURCES.md` and `web/assets/corpus.json`.
- The runtime dependencies listed in the requirements files keep their official licenses. Android SDK tools are build dependencies under the Android SDK terms and are excluded from the release.

- The browser PDF export bundles pdf-lib 1.17.1, @pdf-lib/fontkit 1.1.1, and bidi-js 1.0.3 under their upstream licenses. Noto Sans and Noto Naskh Arabic PDF fonts use the SIL Open Font License.


## Additional comparison material in 1.6

- HAL research metadata is available under [CC0](https://about.hal.science/en/principles/). `web/assets/international.bin` contains plain-text abstracts and bibliographic records, grouped for sampling using contributor affiliation filters. Open the gzip JSON file to see the original title, authors, year and link of each text. These entries contain no publisher PDFs.
- [Global Voices Urdu](https://ur.globalvoices.org/) reports are used under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). The comparison file `web/assets/urdu-stories.bin` contains shortened plain-text selections, with images, media and block quotes removed. Each record carries its title, byline, original link and license. See [individual story credits](GLOBAL_VOICES.md). The Global Voices organization and individual contributors do not endorse this software.
- The samples in this release use short passages for verification. Sources and credit information appear in the matching reports and in the [test notes](../docs/RELEASE_1_6.md). No sample is a student's submission.

## Report layout credit

Releases 1.8 and 1.9 included a credited layout reference from the supplied example. That reference remains only in the earlier archived reports. The current software and all new reports use PakCheck branding.


## Version 1.10 public Urdu text index

The gzip JSON at web/assets/urdu-open.bin stores 987 Urdu Wikipedia introductions, 26 DOAJ abstracts and 78 OpenAlex records. The collection was assembled on 27 December 2026. Each entry carries its own credit and URL. Filtered Urdu-script passages may include other languages.

Urdu Wikipedia contributors retain credit for each introduction. Text extracts and plain-text adaptations remain under [Creative Commons Attribution-ShareAlike 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Each entry links its revision. Follow that entry's history for individual contributors. Titles and links also appear in the reports. The open abstract index uses DOAJ and OpenAlex metadata. OpenAlex entries have a primary location marked CC BY, CC BY-SA, CC0 or public domain. Follow the record link to check publication-level rights and attribution before reuse. The build script turns inverted indexes and HTML into plain text and retains IDs and credits. Treat the underlying publications as separately licensed.

Live publisher responses are processed temporarily. No collection of press articles is bundled. The source-check example contains short credited extracts for testing and links the publisher at each heading. Publishers retain their rights to those excerpts. Earlier numbered PDF examples remain historical records.


## Release 1.11

- The local Word renderer uses [@silurus/ooxml 0.91.2](https://www.npmjs.com/package/@silurus/ooxml), copyright 2026 Yuki Yokotani. The renderer was bundled for browser use and its WebAssembly parser renamed. See the [MIT license](silurus-ooxml.txt) and [upstream component notices](silurus-notices.md).
- The essay branch uses [polsci, ghostbuster-essay-cleaned](https://huggingface.co/datasets/polsci/ghostbuster-essay-cleaned), revision 953b44b7b1d8278a5c955ba0649846900cab4285, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Text was normalized and segmented for feature extraction, training and evaluation. This distribution includes weights, benchmark counts and code. The raw dataset is omitted. See also Verma, Fleisig, Tomlin and Klein, [Ghostbuster](https://arxiv.org/abs/2305.15047).
- The layout example quotes one sentence from [aianus, 3 August 2015, Hacker News](https://news.ycombinator.com/item?id=9999272). Its author retains rights in the source. Live article and social queries are transient comparisons. They do not grant a license to redistribute external posts or full publications.
