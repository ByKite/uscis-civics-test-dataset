# USCIS Naturalization Civics Test (2025 & 2008), Live U.S. Officials & ZIP-to-District Open Dataset

[![Validate dataset](https://github.com/ByKite/uscis-civics-test-dataset/actions/workflows/validate.yml/badge.svg)](https://github.com/ByKite/uscis-civics-test-dataset/actions/workflows/validate.yml)
[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24737426.svg)](https://doi.org/10.5281/zenodo.24737426)
[![Hugging Face Dataset](https://img.shields.io/badge/Hugging_Face-Dataset-FFD21E.svg)](https://huggingface.co/datasets/bykite/uscis-civics-test-dataset)
[![Kaggle Dataset](https://img.shields.io/badge/Kaggle-Dataset-20BEFF.svg)](https://www.kaggle.com/datasets/kitebird/uscis-civics-test-dataset-2025-and-2008-zips)
[![Data License: CC0-1.0](https://img.shields.io/badge/Data_License-CC0--1.0-lightgrey.svg)](./LICENSE)
[![Code License: MIT](https://img.shields.io/badge/Code_License-MIT-blue.svg)](./LICENSE)

A structured, schema-validated, zero-dependency open dataset for the **U.S. Naturalization Civics & English Test**, combining:

1. **2025 USCIS Civics Test (Form M-1778, 128 questions)** — effective for Form N-400 applications filed on or after **October 20, 2025**;
2. **2008 USCIS Civics Test (rev. 08/21, 100 questions)** — applicable to Form N-400 applications filed before **October 20, 2025**;
3. **Live U.S. Federal, State, D.C., Territorial & Congressional Officials** — incumbent President, Vice President, Speaker of the House, Chief Justice, 50 State Governors & Capitals, 100 U.S. Senators, 435 House districts (119th Congress, including Bioguide IDs and vacancies), 6 nonvoting Delegates, explicit USCIS rules for Washington, D.C., and upcoming constitutional inauguration dates;
4. **33,791 U.S. Census 2020 ZCTA5 → 119th Congressional District mappings** — 28,670 single-district and 5,121 split-district ZIP codes ordered by descending land-area overlap with `<1%` GIS polygon sliver filtering;
5. **Official USCIS Reading & Writing Vocabulary Lists** (64 reading + 75 writing entries, rev. 07/14), **50 vocabulary-verified practice sentence pairs**, and **40 plain-English Form N-400 interview legal terms**.

All tables are distributed in **JSON**, **RFC 4180 CSV**, and **JSONL**, accompanied by **JSON Schema Draft 2020-12** definitions, **Frictionless Data Package** manifests (`datapackage.json` & `datapackage-tabular.json`), **`SHA256SUMS.txt`**, and reproducible **Node.js** & **Python** scripts with zero external runtime dependencies.

> **Official Disclaimer**: This is an independent open-data repository and is **not affiliated with, endorsed by, or sponsored by U.S. Citizenship and Immigration Services (USCIS), the U.S. Department of Homeland Security (DHS), or any U.S. government agency**. For official rules and day-of-interview answers, verify directly with [uscis.gov/citizenship](https://www.uscis.gov/citizenship) and [uscis.gov/citizenship/testupdates](https://www.uscis.gov/citizenship/testupdates).

---

## Dataset Inventory & Direct Downloads

### Canonical JSON (`data/json/`)
| File | Records | Description | Schema |
| --- | ---: | --- | --- |
| [`data/json/uscis-2025-128.json`](./data/json/uscis-2025-128.json) | 128 | 2025 USCIS Civics Test (Form M-1778, 09/25), 20 `65/20` flags, 8 `dynamicField` tags | [`uscis-questions.schema.json`](./schemas/uscis-questions.schema.json) |
| [`data/json/uscis-2008-100.json`](./data/json/uscis-2008-100.json) | 100 | 2008 USCIS Civics Test (rev. 08/21), 20 `65/20` flags, 9 `dynamicField` tags | [`uscis-questions.schema.json`](./schemas/uscis-questions.schema.json) |
| [`data/json/us-officials.json`](./data/json/us-officials.json) | 56 jurisdictions / 441 seats | Federal leaders, 50 states + D.C. + 5 territories, 100 Senators, 435 House districts, 6 Delegates | [`us-officials.schema.json`](./schemas/us-officials.schema.json) |
| [`data/json/us-zip-districts.json`](./data/json/us-zip-districts.json) | 33,791 ZCTAs | Compact 5-digit ZCTA5 → 119th Congressional District lookup (441/441 districts covered) | [`us-zip-districts.schema.json`](./schemas/us-zip-districts.schema.json) |
| [`data/json/uscis-reading-writing-vocab.json`](./data/json/uscis-reading-writing-vocab.json) | 64 + 75 + 40 | Official Reading (64) & Writing (75) vocabulary (rev. 07/14) + 40 N-400 legal terms | [`uscis-vocab.schema.json`](./schemas/uscis-vocab.schema.json) |
| [`data/json/uscis-rw-sentences.json`](./data/json/uscis-rw-sentences.json) | 50 pairs | Original reading & writing practice pairs 100% token-verified against official word lists | [`uscis-rw-sentences.schema.json`](./schemas/uscis-rw-sentences.schema.json) |

### Tabular CSV (`data/csv/`) & Line-Delimited JSONL (`data/jsonl/`)
| File | Format | Rows / Lines | Key Columns / Fields |
| --- | --- | ---: | --- |
| [`data/csv/uscis-2025-128.csv`](./data/csv/uscis-2025-128.csv) | CSV | 128 | `number, category, subcategory, question, accepted_answers, is_65_20_exempt, dynamic_field` |
| [`data/csv/uscis-2008-100.csv`](./data/csv/uscis-2008-100.csv) | CSV | 100 | `number, category, subcategory, question, accepted_answers, is_65_20_exempt, dynamic_field` |
| [`data/csv/us-officials-federal.csv`](./data/csv/us-officials-federal.csv) | CSV | 6 | `field, office, name, accepted_answers, party, term_start, term_end, as_of_date` |
| [`data/csv/us-officials-states.csv`](./data/csv/us-officials-states.csv) | CSV | 56 | `code, name, jurisdiction_type, capital, governor_or_mayor, governor_party, senator_1, senator_2, ...` |
| [`data/csv/us-officials-house.csv`](./data/csv/us-officials-house.csv) | CSV | 441 | `district, state, seat_type, status, name, party, bioguide_id, vacancy_note, as_of_date` |
| [`data/csv/us-zip-districts.csv`](./data/csv/us-zip-districts.csv) | CSV | 33,791 | `zip, districts, district_count, primary_state, is_split` |
| [`data/csv/uscis-reading-vocab.csv`](./data/csv/uscis-reading-vocab.csv) | CSV | 64 | `category, word` |
| [`data/csv/uscis-writing-vocab.csv`](./data/csv/uscis-writing-vocab.csv) | CSV | 75 | `category, word` |
| [`data/csv/uscis-rw-sentences.csv`](./data/csv/uscis-rw-sentences.csv) | CSV | 50 | `id, topic, reading_sentence, writing_sentence, focus_words` |
| [`data/csv/n400-interview-vocabulary.csv`](./data/csv/n400-interview-vocabulary.csv) | CSV | 40 | `term, plain_english_definition, interview_context` |
| [`data/jsonl/uscis-2025-128.jsonl`](./data/jsonl/uscis-2025-128.jsonl) | JSONL | 128 | One JSON object per 2025 question |
| [`data/jsonl/uscis-2008-100.jsonl`](./data/jsonl/uscis-2008-100.jsonl) | JSONL | 100 | One JSON object per 2008 question |
| [`data/jsonl/uscis-rw-sentences.jsonl`](./data/jsonl/uscis-rw-sentences.jsonl) | JSONL | 50 | One JSON object per reading/writing sentence pair |

Machine-readable manifests: [`datapackage.json`](./datapackage.json) (all 19 resources), [`datapackage-tabular.json`](./datapackage-tabular.json) (Frictionless Tabular Data Package for the 10 CSV tables), [`SHA256SUMS.txt`](./SHA256SUMS.txt), and [`CITATION.cff`](./CITATION.cff).

### Permanent Archive & Public Mirrors
- **Zenodo (Permanent CERN Archive & DOI)**: [`10.5281/zenodo.24737426`](https://doi.org/10.5281/zenodo.24737426) ([record page](https://zenodo.org/records/24737426))
- **Hugging Face Datasets**: [`bykite/uscis-civics-test-dataset`](https://huggingface.co/datasets/bykite/uscis-civics-test-dataset)
- **Kaggle Datasets**: [`kitebird/uscis-civics-test-dataset-2025-and-2008-zips`](https://www.kaggle.com/datasets/kitebird/uscis-civics-test-dataset-2025-and-2008-zips)

---

## Edition Rules Summary (2025 vs. 2008)

| Form N-400 Filing Date | Test Edition | Question Bank | Max Asked | Pass Threshold | Early-Stop Failure | 65/20 Pool |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| Before **2025-10-20** | 2008 (rev. 08/21) | 100 | 10 | 6 correct | 5 wrong | 20 starred questions (6/10 to pass) |
| On or after **2025-10-20** | 2025 (Form M-1778) | 128 | 20 | 12 correct | 9 wrong | 20 starred questions (6/10 to pass) |

---

## Federal Officials Snapshot (as of `2026-11-28`, 119th Congress)

| Office / Field | Current Primary Answer | USCIS Accepted Answers |
| --- | --- | --- |
| President (`president`) | Donald J. Trump | Donald J. Trump; Donald Trump; Trump |
| Vice President (`vice_president`) | JD Vance | JD Vance; Vance |
| President's Political Party (`president_party`) | Republican | Republican; Republican Party; Republican (Party) |
| Speaker of the House (`speaker_of_house`) | Mike Johnson | Mike Johnson; Johnson; James Michael Johnson (birth name) |
| Chief Justice (`chief_justice`) | John G. Roberts, Jr. | John Roberts; John G. Roberts, Jr.; Roberts |
| U.S. Supreme Court Seats | 9 | nine (9) |

### Upcoming Scheduled Sync Milestones
- **2026-12-07**: Alaska & Hawaii gubernatorial inaugurations
- **2027-01-02**: District of Columbia Mayoral inauguration
- **2027-01-03**: 120th U.S. Congress convenes (Senators, House Representatives, Delegates, Speaker of the House)
- **2027-01-20**: Remaining January 2027 U.S. state gubernatorial inaugurations

The workflow [`.github/workflows/sync-officials.yml`](./.github/workflows/sync-officials.yml) checks upstream sources every Monday at `06:00 UTC` and opens a pull request automatically whenever an officeholder record or upstream revision changes.

---

## Quick Start & Usage Examples

### Load directly in Python (Pandas or stdlib)
```python
import pandas as pd

base = "https://raw.githubusercontent.com/ByKite/uscis-civics-test-dataset/main/data/csv"
q2025 = pd.read_csv(f"{base}/uscis-2025-128.csv")
zips = pd.read_csv(f"{base}/us-zip-districts.csv", dtype={"zip": str})

print(q2025[q2025["is_65_20_exempt"]][["number", "question"]].head())
print(zips[zips["zip"] == "90012"])
```

### Run included zero-dependency CLI examples
```bash
# Node.js 20+
node examples/node-lookup.mjs 90012   # Split ZIP in Los Angeles, CA (CA-34, CA-30)
node examples/node-lookup.mjs 20001   # Washington, D.C. (USCIS non-state rules + Mayor + Delegate)

# Python 3.9+
python3 examples/python_lookup.py 90012
python3 examples/python_lookup.py 10003
```

### Validate & Rebuild Exports Locally
```bash
npm run build         # Regenerate data/csv/*, data/jsonl/*, datapackage*.json, SHA256SUMS.txt
npm test              # Verify zero drift (--check), 43,591+ integrity assertions, and example lookups
npm run sync:officials # Refresh data/json/us-officials.json from live upstream sources
npm run sync:zips      # Rebuild data/json/us-zip-districts.json from Census ZCTA5->CD119 table
```

---

## Upstream Provenance & Licensing

- **Datasets (`data/`, `schemas/`, `datapackage*.json`, `SHA256SUMS.txt`)**: Dedicated to the public domain under [**CC0 1.0 Universal**](./LICENSE). U.S. Federal Government works (USCIS M-1778, 2008 Civics Test, Reading & Writing Vocabulary Lists, and U.S. Census Bureau ZCTA5 relationship files) are public domain under `17 U.S.C. § 105`.
- **Scripts, Examples & Workflows (`scripts/`, `examples/`, `.github/`)**: Released under the [**MIT License**](./LICENSE).
- Full upstream URLs, commit SHAs, revision IDs, and ZCTA5 boundary-sliver methodology are documented in [`SOURCES.md`](./SOURCES.md).

---

## Maintained By & Downstream Reference

Maintained by the open-data contributors behind [CivicsTutor](https://civicstutor.com). This dataset powers the free, ad-free web reference tools and offline study guides on `civicstutor.com`:

- [2025 & 2008 Interactive Practice Test](https://civicstutor.com/en/citizenship-practice-test)
- [2025 USCIS Civics Test (128 Questions)](https://civicstutor.com/en/2025-civics-test-128-questions)
- [2008 USCIS Civics Test (100 Questions)](https://civicstutor.com/en/2008-civics-test-100-questions)
- [65/20 Exemption Study Guide & Questions](https://civicstutor.com/en/65-20-exemption)
- [Current U.S. Officials Answers Table](https://civicstutor.com/en/current-us-officials-answers)
- [5-Digit ZIP Representative & Officials Lookup](https://civicstutor.com/en/who-is-my-representative)
- [50 Reading & Writing Practice Sentences](https://civicstutor.com/en/reading-writing-practice-sentences)
- [2025 vs. 2008 Civics Test Comparison](https://civicstutor.com/en/2025-vs-2008-civics-test)
- [2027 Congress & Governor Official Answer Changes Tracker](https://civicstutor.com/en/2027-civics-test-official-changes)
- [7 Free Printable CC0 PDFs & Embeddable Widgets for Libraries and ESL Classes](https://civicstutor.com/for-educators)
- [CivicsTutor on Google Play (Android)](https://play.google.com/store/apps/details?id=blog.thecode.civicstutor)
