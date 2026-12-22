# Autobiography source text

Hassan Heshmat, _Tajārubī fī al-fann wa-al-ḥayāh_ (تجاربي في الفن والحياة, "My experiences in art and life"), al-Hayʾa al-Miṣriyya al-ʿĀmma lil-Kitāb. Open-access scan: <https://doi.org/10.58144/20240607-000>. Planning for the view that will use it is in issue #80.

The scan used is `Hassan_Heshmat_Autobiogriofie.pdf` (66 PDF pages, SHA-256 `f0756fdd4ff8da7695bb1c9018e70f0e94d65f2681c6d565995e1da99f915a9e`). It is not committed. The copy carries a handwritten dedication to Dr Ahmed Hegazy dated 25 February 1997 (OCR page 2).

## Files

| File                        | Content                                                                                                     |
| --------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `tajaribi-ocr.txt`          | Uncorrected OCR, one block per single page, separated by `--- Page N ---` (the first page has no marker)    |
| `page-map.csv`              | OCR page → source PDF page and half (`right`, `left` or `whole`)                                            |
| `split_spreads.py`          | The script that split the two-page spreads                                                                  |
| `segment.py`                | Builds `paragraphs.json`: sections, paragraphs with stable ids, OCR and printed pages                       |
| `extract_entities.py`       | Entity extraction with the Claude API, one request per section, into `extraction/`                          |
| `consolidate.py`            | One Claude request that merges duplicate entities and proposes drops: `extraction/consolidation.json`       |
| `build_review.py`           | Groups mentions into entities: `extraction/entities.json` and the review sheet `extraction/review.csv`      |
| `geocode.py`                | Search queries by Claude and coordinates from OpenStreetMap Nominatim: `extraction/geocoding.json`          |
| `build_site_data.py`        | The website's data: `src/lib/data/memoir.json` and `memoir-passages.json`, shown at `/memoir/`              |
| `extraction/overrides.json` | Editors' corrections, applied last by `build_site_data.py`: see [Correcting the data](#correcting-the-data) |
| `requirements.txt`          | Third-party packages the scripts import                                                                     |
| `test_pipeline.py`          | Tests of the scripts, and that the committed data equals a rebuild (`python -m unittest`)                   |

## How the text was made

1. **Splitting.** 55 of the 66 PDF pages are two-page spreads. `split_spreads.py` (PyMuPDF) crops each spread into two pages, right half first because the book reads right to left. On text spreads the cut follows the gutter line found in the middle eighth of the page; photo plates are cut at the middle. PDF page 65, a small landscape photograph of the Hassan Heshmat Museum sign, is kept whole. Result: 121 single pages.
2. **OCR.** `AI_ocr_extraction/02_gemini_ocr_processor.py --model claude-sonnet-5-5` from [iwac-ai-pipelines](https://github.com/fmadore/iwac-ai-pipelines), run on 23 October 2026: Claude Sonnet 5.5, effort `low`, one page per request, the pipeline's standard OCR system prompt. 121/121 pages succeeded; 40 photo pages returned no text.
3. **Two manual edits.** On OCR pages 91 and 107 the model added an English sentence describing the photograph instead of transcribing it. Those sentences were removed; nothing else has been changed.

## Entity extraction

Run in order with Python 3.11+ and the packages in `requirements.txt` (`pip install -r requirements.txt`; `anthropic` for the Claude steps, `pymupdf` for `split_spreads.py` only). `extract_entities.py`, `consolidate.py` and `geocode.py` need `ANTHROPIC_API_KEY`:

```bash
python segment.py
python extract_entities.py
python consolidate.py
python build_review.py
python geocode.py
python build_site_data.py
```

`test_pipeline.py` tests the pure helpers (segmentation, record-field parsing, mention checks, grouping, consolidation checks, overrides, Arabic form matching and passage building) with the standard library only: no package, network, API key or PDF, and nothing is written to `extraction/` or the site's data. It also checks that the offline steps reproduce the committed files: `tajaribi-ocr.txt` re-segmented gives `paragraphs.json`, `build_review.py` gives `entities.json` and `review.csv`, and `build_site_data.py` gives `memoir.json` and `memoir-passages.json`. So a correction typed into a generated file fails the tests. Run it from this directory with `python -m unittest`; CI runs it on every push.

1. **Segmentation.** Lines holding only a number are the book's printed pages and become paragraph metadata. The front and back matter open at fixed blocks (`OPENERS` in `segment.py`): cover and dedication, Tharwat Okasha's preface, Ahmed Nawar's essay, the plates, the caption index, the press statistics, the back cover and the typed CV of January 1999 inserted in this copy, which continues after the museum ticket. In the author's own account (OCR pages 10–63), a short line ending in a colon opens a section and a paragraph cut by a page break is joined to the next page. Result: 53 sections, 451 paragraphs.
2. **Extraction.** `claude-sonnet-5-5`, effort `medium`, structured JSON output. Each request carries the whole segmented book and the site's catalogue (artworks, residences, People) in a cached system prompt and asks for one section, so names stay consistent and references across sections resolve. Every mention gives its paragraph, its exact form in the text, Arabic and English names, a short description from the book, date, place, a catalogue link and an uncertainty flag. No refusal fallback is configured: a section another model would have answered is recorded as failed instead. Each mention is checked: the paragraph must belong to the section, the quoted form must occur in it, a link must name an existing record. Run of 23 October 2026: 53 sections, 989 mentions, 7 forms not found in the text, about US$2.30. A re-run extracts only sections that have no result yet. A section made with another model, effort, prompt or catalogue (editing one record's description changes the prompt of every section) is kept and listed, and re-extracted only with `--refresh` or `--sections`: a new extraction renumbers the entities and voids the consolidation.
3. **First-pass grouping** (`build_review.py`). Mentions are grouped by linked person or residence record, otherwise by type and English name: 522 entities. Because each section was extracted on its own, one entity can carry two English spellings (Ezz El-Din Hammouda / Ezzeddin Hamouda), exhibitions are named freely, and the model sometimes linked a city or company to the artwork record at that site (Paris → the EgyptAir work).
4. **Consolidation** (`consolidate.py`). One request to `claude-sonnet-5-5`, effort `high`, with a summary of every first-pass entity (names, forms in the text, descriptions, dates, places, sections) and the catalogue. It returns groups: which entities are the same, their canonical names, type and record, and whether to keep them or propose a drop (the narrator himself, an event that is not an exhibition, an unnamed official). The answer is checked: every first-pass entity must be in exactly one group and every record must exist. `build_review.py` applies it only to the first pass it was made from. Run of 23 October 2026: 44 merges, 10 proposed drops, no check failures, about US$0.70. Result: 468 entities (104 people, 119 places, 152 organisations, 48 artworks, 45 exhibitions), 52 linked to a site record.

5. **Places** (`geocode.py`). For each kept place the model writes a search query and a level (country, region, city, district, street, site); Nominatim returns the coordinates and the OpenStreetMap object. Eleven queries that found nothing or the wrong place (Gaza in Mozambique, Haram near Saqqara) are corrected by hand in `MANUAL_QUERIES`. 117 of 119 places are located. The places are those the consolidation kept and those an editor restored with `keep: true`. The model's answer is saved as soon as it arrives and each place as it is geocoded; a request that fails on the network or with a 429 or 5xx answer is retried with a growing pause, and a re-run resumes where a failed one stopped.
6. **Website** (`build_site_data.py`). Writes `src/lib/data/memoir.json` for the Memoir page (`/memoir/`): names, Arabic forms, mention counts, printed pages, catalogue links, coordinates, the places each exhibition was held in (for the itinerary map) and the figures its methodology cites. No passage of the book is copied there; the passages go to `src/lib/data/memoir-passages.json`, which the page loads only when a reader selects a page number. It holds, for each name on the page, the paragraphs that name it (only those, uncorrected OCR) with the position of each of its recorded forms. A form is matched exactly, with the li- of للدانمارك, and otherwise with ة/ه, ى/ي, the hamza seats and short vowels folded; a match must end a word and may begin after one to three proclitic letters (بالقاهرة), so مصر does not match المصرية. Forms that still cannot be found are listed as warnings in the dialog. Proposed drops are left out, and so are organisations without a catalogue link, which the page does not show. The editors' corrections in `extraction/overrides.json` are applied last. The page says the method is experimental and the data not yet validated. The catalogue links are also copied to `src/lib/data/memoir-records.json`, which the artwork, residence and People pages read for their "In the memoir" section; `build_site_data.py` writes it with the other two files, and `test_pipeline.py` checks it against a rebuild.

For the review, `review.csv` shows one row per entity, with its forms in the text, book pages, the first passage, the consolidation's reason and the first-pass entities it merged. Proposed drops are rows like the others, marked "proposed drop" with the reason; nothing is removed without the reviewer. The file is UTF-8 with a byte-order mark so that Excel shows the Arabic. It is rewritten on every run, so decisions are not written into it: they go into `extraction/overrides.json`. Artwork records on the site describe sites, so several works can share one record (the obelisk and the lion at Oriental Weavers).

## Correcting the data

`entities.json`, `geocoding.json`, `review.csv`, `memoir.json`, `memoir-records.json` and `memoir-passages.json` are generated: the next run of the pipeline rewrites them, and the tests fail when they differ from a rebuild. A correction goes into `extraction/overrides.json`, under `entities`, keyed by the entity's type and English name as `entities.json` gives them (`"person: Ahmed Hegazy"`, `"place: Berlin"`). Keys survive a re-run that renumbers the ids.

| To correct                                   | Field                                                                                                                        |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| The English or Arabic name shown on the page | `name`, `nameAr`                                                                                                             |
| A person's description                       | `description`                                                                                                                |
| A place's position on the map                | `lat` and `lng`, together. The place is then shown without an OpenStreetMap link and counted as placed by hand.              |
| Where an exhibition was held                 | `places`, a list of place keys (`"place: Budapest"`). It replaces the extraction's link, which often gives the country only. |
| A name that is not one to keep               | `drop`, with the reason                                                                                                      |
| A proposed drop that should be kept          | `keep: true`                                                                                                                 |
| A duplicate                                  | `merge`, with the key of the entity it belongs to. That entity keeps its name, type and record; the mentions are pooled.     |

Add a `note` saying why, with the source. A correction that no editor has checked against the book yet, such as one proposed by an AI assistant, also gets `pending: true`: it is applied, but the Memoir page counts it apart from the editors' corrections. Once it is confirmed, remove `pending` and reword the note. Then run `python build_site_data.py` and `python -m unittest`. An override whose key names no entity, or that has an unknown field, stops the build instead of being skipped, so a rename in a later extraction cannot drop a correction silently.

A wrong search query for a place is corrected in `MANUAL_QUERIES` in `geocode.py` instead, so that Nominatim locates it again and the point keeps its OpenStreetMap source. A wrong reading of the text is not corrected in the data at all: the text is the uncorrected OCR (see Known limits).

## Known limits

- The text is **not proofread**. A sample page (OCR page 20) matched the scan word for word, but names, dates and numbers must be checked against the scan before they are published.
- `[?]` marks a reading the model could not make, mostly handwriting and photo captions. Square brackets around whole passages (for example on OCR page 32) reproduce the book's own brackets.
- Captions photographed inside plates are transcribed as they appear, including likely misreadings: OCR page 109 reads the RTM plaque as "HASSAN EL SHAAT" and page 112 has "حسين حشمت".
- The passage dialog of the Memoir page publishes the paragraphs that name each entity (293 of 451). The project's maintainer approved publishing this transcription on the site on 21 December 2026 ([#123](https://github.com/ZMO-Berlin/Global-Heshmat/issues/123)). That covers its display here; it is not a licence to reuse the text.
