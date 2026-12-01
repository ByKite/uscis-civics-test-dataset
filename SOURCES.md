# Data Sources, Provenance & Methodology

> **Independence Notice**: This repository is an independent open-data project and is **not affiliated with, endorsed by, or sponsored by U.S. Citizenship and Immigration Services (USCIS), the U.S. Department of Homeland Security (DHS), or any U.S. government agency**. For official rules and day-of-interview answers, always verify directly against [uscis.gov/citizenship](https://www.uscis.gov/citizenship) and [uscis.gov/citizenship/testupdates](https://www.uscis.gov/citizenship/testupdates).

---

## 1. Upstream Sources

| Dataset | Primary Upstream Source | Official URL / Provenance | License / Legal Basis |
| --- | --- | --- | --- |
| **2025 Civics Test (128 Questions)** | USCIS Form M-1778 (09/25), effective Oct 20, 2025 | [2025-Civics-Test-128-Questions-and-Answers.pdf](https://www.uscis.gov/sites/default/files/document/questions-and-answers/2025-Civics-Test-128-Questions-and-Answers.pdf) | U.S. Federal Government Public Domain (`17 U.S.C. § 105`) |
| **2008 Civics Test (100 Questions)** | USCIS Office of Citizenship (rev. 08/21) | [OoC_100_Questions_2008_Civics_Test_V1.pdf](https://www.uscis.gov/sites/default/files/document/questions-and-answers/OoC_100_Questions_2008_Civics_Test_V1.pdf) | U.S. Federal Government Public Domain (`17 U.S.C. § 105`) |
| **Official Reading & Writing Vocabulary** | USCIS Reading Vocabulary (64 entries) & Writing Vocabulary (75 entries), rev. 07/14 | [USCIS Study Materials](https://www.uscis.gov/citizenship/find-study-materials-and-resources/study-for-the-test) | U.S. Federal Government Public Domain (`17 U.S.C. § 105`) |
| **50 Reading & Writing Practice Sentences** | Original educational sentence pairs constructed strictly from the official USCIS Reading & Writing vocabulary lists (100% token-verified by `scripts/validate.mjs`) | Derived strictly from rev. 07/14 official word lists | CC0 1.0 Universal |
| **40 N-400 Legal Interview Terms** | Original plain-English definitions & interview contexts for common Form N-400 Part 9 ("Have you ever...") terms | Referenced against [Form N-400](https://www.uscis.gov/n-400) | CC0 1.0 Universal |
| **Federal & Congressional Officials** | `unitedstates/congress-legislators` + USCIS Official Test Updates page | [congress-legislators](https://github.com/unitedstates/congress-legislators) (`legislators-current.json`, `executive.json`) & [USCIS Check for Test Updates](https://www.uscis.gov/citizenship/find-study-materials-and-resources/check-for-test-updates) | CC0 1.0 / Public Domain (`17 U.S.C. § 105`) |
| **State & Territorial Governors / D.C. Mayor** | Wikipedia MediaWiki API rosters citing the National Governors Association (NGA) Roster | [List of current United States governors](https://en.wikipedia.org/wiki/List_of_current_United_States_governors) & [Mayor of the District of Columbia](https://en.wikipedia.org/wiki/Mayor_of_the_District_of_Columbia) | Factual officeholder records (non-copyrightable facts under *Feist*, 499 U.S. 340); Wikipedia roster source noted per CC BY-SA 4.0 |
| **5-Digit ZIP (ZCTA5) → 119th Congressional District** | U.S. Census Bureau 2020 ZCTA5 to 119th Congressional District Relationship File | [tab20_cd11920_zcta520_natl.txt](https://www2.census.gov/geo/docs/maps-data/data/rel2020/cd-sld/tab20_cd11920_zcta520_natl.txt) | U.S. Federal Government Public Domain (`17 U.S.C. § 105`) |

---

## 2. Methodology Notes

### Dynamic Official Questions
- **2025 edition (128 questions)** tags 8 questions with `dynamicField`: `president`, `vice_president`, `speaker_of_house`, `chief_justice`, `us_senators`, `us_representative`, `governor`, and `state_capital`.
- **2008 edition (100 questions)** tags 9 questions with `dynamicField` (adding `president_party`).
- Federal dynamic questions include USCIS-accepted variants (full name, common name, surname) synchronized against `us-officials.json`.
- **District of Columbia & Territories**: `us-officials.json` explicitly encodes USCIS interview rules for Washington, D.C. (not a state, no governor, no state capital, no U.S. senators, has Mayor and nonvoting House Delegate) and the 5 U.S. territories (`AS`, `GU`, `MP`, `PR`, `VI`).

### ZCTA5 → Congressional District Boundary Sliver Filtering
- Raw Census polygon intersections sometimes create sub-1% geographic boundary slivers where a residential ZIP code barely touches a neighboring congressional district along a road or waterway.
- `scripts/sync-zip-districts.mjs` sorts districts for each 5-digit ZCTA5 by descending `AREALAND_PART` (then `AREAWATER_PART`), always retains the primary district, and drops secondary overlaps representing `< 1%` of total ZCTA land area.
- Out of **33,791** ZCTAs, **28,670** map to a single district and **5,121** genuinely span multiple congressional districts (ordered primary-first). Applicants living in a split ZIP should verify their street address at [house.gov/representatives/find-your-representative](https://www.house.gov/representatives/find-your-representative).

### Scheduled Official Transitions
`us-officials.json` tracks constitutional inauguration milestones and is automatically re-checked via `.github/workflows/sync-officials.yml`:
- **2026-12-07**: Alaska & Hawaii gubernatorial inaugurations
- **2027-01-02**: District of Columbia Mayoral inauguration
- **2027-01-03**: 120th U.S. Congress convenes (Senators, House Representatives, Delegates, Speaker of the House)
- **2027-01-20**: Remaining January 2027 U.S. state gubernatorial inaugurations
