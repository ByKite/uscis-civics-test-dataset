#!/usr/bin/env node
// Validate the canonical datasets, exports, schemas and integrity metadata.
// Usage: node scripts/validate.mjs
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const SCHEMA_SOURCES = {
  "uscis-questions": ["uscis-2025-128", "uscis-2008-100"],
  "us-officials": ["us-officials"],
  "us-zip-districts": ["us-zip-districts"],
  "uscis-vocab": ["uscis-reading-writing-vocab"],
  "uscis-rw-sentences": ["uscis-rw-sentences"],
};

const VALID_DYNAMIC_FIELDS = new Set([
  null,
  "president",
  "vice_president",
  "speaker_of_house",
  "chief_justice",
  "governor",
  "us_senators",
  "us_representative",
  "state_capital",
  "president_party",
]);

const US_50_STATES = [
  "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "FL", "GA",
  "HI", "ID", "IL", "IN", "IA", "KS", "KY", "LA", "ME", "MD",
  "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NH", "NJ",
  "NM", "NY", "NC", "ND", "OH", "OK", "OR", "PA", "RI", "SC",
  "SD", "TN", "TX", "UT", "VT", "VA", "WA", "WV", "WI", "WY",
];

const TERRITORY_CODES = ["AS", "GU", "MP", "PR", "VI"];

const EXPECTED_6520_2025 = [
  2, 7, 12, 20, 30, 36, 38, 39, 44, 52,
  61, 66, 74, 78, 86, 94, 113, 115, 121, 126,
];

const EXPECTED_6520_2008 = [
  6, 11, 13, 17, 20, 27, 28, 44, 45, 49,
  54, 56, 70, 75, 78, 85, 94, 95, 97, 99,
];

const failures = [];
let checksRun = 0;

function check(condition, message) {
  checksRun++;
  if (!condition) {
    failures.push(message);
  }
}

function readText(filename) {
  const raw = fs.readFileSync(path.join(ROOT, filename), "utf8");
  check(!raw.includes("\uFFFD"), `${filename}: contains Unicode replacement char U+FFFD`);
  check(!/[\x00-\x08\x0B\x0C\x0E-\x1F]/.test(raw), `${filename}: contains unexpected ASCII control characters`);
  return raw;
}

function parseJson(text, label) {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`${label}: ${error.message}`);
  }
}

function readJson(filename) {
  return parseJson(readText(filename), filename);
}

function readLfText(filename) {
  const text = readText(filename);
  check(!text.includes("\r"), `${filename}: expected LF line endings`);
  return text;
}

function validateCivicsBank(data, { filename, expectedVersion, expectedCount, expected6520, expectedDynamicFields }) {
  check(data.version === expectedVersion, `${filename}: version must be "${expectedVersion}", got "${data.version}"`);
  check(
    typeof data.officialSourceUrl === "string" && data.officialSourceUrl.startsWith("https://www.uscis.gov/"),
    `${filename}: officialSourceUrl must be an https://www.uscis.gov/ URL`
  );
  check(
    typeof data.retrievedAt === "string" && /^\d{4}-\d{2}-\d{2}T/.test(data.retrievedAt),
    `${filename}: retrievedAt must be ISO-8601 timestamp`
  );
  check(data.totalQuestions === expectedCount, `${filename}: totalQuestions must be ${expectedCount}, got ${data.totalQuestions}`);
  check(Array.isArray(data.questions) && data.questions.length === expectedCount, `${filename}: questions array must have length ${expectedCount}`);

  const exemptNums = [];
  const foundDynamic = new Set();

  for (let i = 0; i < data.questions.length; i++) {
    const q = data.questions[i];
    const expectedNum = i + 1;
    check(q.number === expectedNum, `${filename}: question at index ${i} has number ${q.number}, expected ${expectedNum}`);
    check(typeof q.category === "string" && q.category.trim().length > 0, `${filename} Q${q.number}: missing category`);
    check(typeof q.subcategory === "string" && q.subcategory.trim().length > 0, `${filename} Q${q.number}: missing subcategory`);
    check(typeof q.question === "string" && q.question.trim().length >= 8, `${filename} Q${q.number}: question text too short or missing`);
    check(!q.question.endsWith("*"), `${filename} Q${q.number}: question text still has trailing asterisk "*"`);
    check(
      !q.question.includes("uscis.gov") && !q.question.includes("If you are 65 years old"),
      `${filename} Q${q.number}: page header/footer leaked into question text`
    );
    check(typeof q.is6520Exempt === "boolean", `${filename} Q${q.number}: is6520Exempt must be boolean`);
    check(VALID_DYNAMIC_FIELDS.has(q.dynamicField), `${filename} Q${q.number}: invalid dynamicField "${q.dynamicField}"`);
    check(
      Array.isArray(q.acceptedAnswers) && q.acceptedAnswers.length >= 1,
      `${filename} Q${q.number}: must have at least 1 accepted answer`
    );

    for (const ans of q.acceptedAnswers || []) {
      check(typeof ans === "string" && ans.trim().length > 0, `${filename} Q${q.number}: empty acceptedAnswer`);
      check(!/^[•▪]/.test(ans), `${filename} Q${q.number}: bullet symbol leaked into answer "${ans}"`);
      check(
        !/\b\d+\s+of\s+19\b/.test(ans) && !ans.includes("If you are 65 years old"),
        `${filename} Q${q.number}: page footer leaked into answer "${ans}"`
      );
      if (
        q.dynamicField &&
        ["president", "vice_president", "speaker_of_house", "chief_justice", "president_party"].includes(q.dynamicField)
      ) {
        check(
          !ans.toLowerCase().startsWith("visit uscis.gov"),
          `${filename} Q${q.number}: federal dynamic question should hold current USCIS answer, not placeholder "${ans}"`
        );
      }
    }

    if (q.is6520Exempt) exemptNums.push(q.number);
    if (q.dynamicField !== null) foundDynamic.add(q.dynamicField);
  }

  check(exemptNums.length === 20, `${filename}: expected strictly 20 65/20 exempt questions, got ${exemptNums.length}`);
  check(
    JSON.stringify(exemptNums) === JSON.stringify(expected6520),
    `${filename}: 65/20 exempt question numbers mismatch. Got [${exemptNums.join(", ")}]`
  );

  for (const field of expectedDynamicFields) {
    check(foundDynamic.has(field), `${filename}: missing expected dynamicField "${field}"`);
  }
  check(
    foundDynamic.size === expectedDynamicFields.length,
    `${filename}: unexpected dynamicField count (got ${foundDynamic.size}, expected ${expectedDynamicFields.length})`
  );
}

function validateVocab(data) {
  const filename = "uscis-reading-writing-vocab.json";
  check(typeof data.retrievedAt === "string" && /^\d{4}-\d{2}-\d{2}T/.test(data.retrievedAt), `${filename}: invalid retrievedAt`);

  for (const key of ["readingVocabulary", "writingVocabulary"]) {
    const sec = data[key];
    check(Boolean(sec), `${filename}: missing ${key}`);
    check(
      typeof sec.officialSourceUrl === "string" && sec.officialSourceUrl.startsWith("https://www.uscis.gov/"),
      `${filename}: ${key}.officialSourceUrl must be uscis.gov`
    );
    check(Array.isArray(sec.categories) && sec.categories.length === 8, `${filename}: ${key} must have 8 official categories`);
    let count = 0;
    for (const cat of sec.categories) {
      check(typeof cat.category === "string" && cat.category.length > 0, `${filename}: ${key} empty category`);
      check(Array.isArray(cat.words) && cat.words.length > 0, `${filename}: ${key}.${cat.category} has no words`);
      for (const w of cat.words) {
        check(typeof w === "string" && w.trim().length > 0 && !w.includes("•"), `${filename}: invalid vocab word "${w}"`);
        count++;
      }
    }
    check(count === sec.totalEntries, `${filename}: ${key}.totalEntries (${sec.totalEntries}) != actual word count (${count})`);
  }

  check(data.readingVocabulary.totalEntries >= 60, `${filename}: readingVocabulary too few entries (${data.readingVocabulary.totalEntries})`);
  check(data.writingVocabulary.totalEntries >= 70, `${filename}: writingVocabulary too few entries (${data.writingVocabulary.totalEntries})`);

  const n400 = data.n400HaveYouEverVocabulary;
  check(Boolean(n400) && Array.isArray(n400.terms), `${filename}: missing n400HaveYouEverVocabulary.terms`);
  check(n400.terms.length >= 30 && n400.terms.length <= 50, `${filename}: N-400 vocab should have 30-50 terms, got ${n400.terms.length}`);
  check(n400.totalTerms === n400.terms.length, `${filename}: n400.totalTerms mismatch`);
  const seenTerms = new Set();
  for (const item of n400.terms) {
    check(typeof item.term === "string" && item.term.trim().length > 0, `${filename}: empty N-400 term`);
    check(!seenTerms.has(item.term.toLowerCase()), `${filename}: duplicate N-400 term "${item.term}"`);
    seenTerms.add(item.term.toLowerCase());
    check(typeof item.plainEnglishDefinition === "string" && item.plainEnglishDefinition.length >= 15, `${filename}: N-400 definition too short for "${item.term}"`);
    check(typeof item.interviewContext === "string" && item.interviewContext.length >= 15, `${filename}: N-400 context too short for "${item.term}"`);
  }
}

function vocabTokens(text) {
  if (typeof text !== "string") return [];
  return text.toLowerCase().replace(/['’]/g, "").replace(/\b([a-z])\.(?=[a-z]\.)/g, "$1")
    .split(/[\s/.,?!]+/).filter(Boolean);
}

function validateRwSentences(data, vocab) {
  const filename = "uscis-rw-sentences.json";
  const wordsIn = (section) => new Set(section.categories.flatMap((cat) => cat.words.flatMap(vocabTokens)));
  const reading = wordsIn(vocab.readingVocabulary);
  const writing = wordsIn(vocab.writingVocabulary);
  const allWords = new Set([...reading, ...writing]);
  const ids = new Set();
  check(data.totalSentences === 50 && Array.isArray(data.sentences) && data.sentences.length === 50,
    `${filename}: expected 50 sentence pairs`);
  for (const [index, item] of (Array.isArray(data.sentences) ? data.sentences : []).entries()) {
    const id = typeof item?.id === "string" ? item.id.trim() : "";
    check(id && !ids.has(id), `${filename} entry ${index + 1}: missing or duplicate id "${id}"`);
    ids.add(id);
    check(typeof item?.topic === "string" && item.topic.trim(), `${filename} ${id}: missing topic`);
    const checkWords = (field, text, allowed) => {
      const tokens = vocabTokens(text);
      check(tokens.length > 0, `${filename} ${id}: empty ${field}`);
      for (const token of tokens) {
        check(allowed.has(token), `${filename} ${id}: "${token}" in ${field} is not in the official vocabulary`);
      }
    };
    checkWords("readingSentence", item?.readingSentence, reading);
    checkWords("writingSentence", item?.writingSentence, writing);
    check(Array.isArray(item?.focusWords) && item.focusWords.length > 0, `${filename} ${id}: missing focusWords`);
    if (Array.isArray(item?.focusWords)) {
      for (const word of item.focusWords) checkWords("focusWords", word, allWords);
    }
  }
}

function validateOfficials(data) {
  const filename = "us-officials.json";
  check(/^\d{4}-\d{2}-\d{2}$/.test(data.asOfDate), `${filename}: invalid asOfDate`);
  check(/^\d{4}-\d{2}-\d{2}T/.test(data.retrievedAt), `${filename}: invalid retrievedAt`);
  check(typeof data.congressNumber === "number" && data.congressNumber >= 119, `${filename}: invalid congressNumber`);
  check(Boolean(data.sources?.congressLegislators?.commitSha), `${filename}: missing congress-legislators commitSha`);
  check(Boolean(data.sources?.uscisTestUpdates?.url), `${filename}: missing uscisTestUpdates source`);
  check(Boolean(data.sources?.stateGovernors?.revisionId), `${filename}: missing stateGovernors revisionId`);

  // Federal leaders
  for (const key of ["president", "vicePresident", "presidentParty", "speakerOfHouse", "chiefJustice"]) {
    const entry = data.federal?.[key];
    check(Boolean(entry) && typeof entry.name === "string" && entry.name.trim().length > 0, `${filename}: missing federal.${key}.name`);
    check(Array.isArray(entry?.acceptedAnswers) && entry.acceptedAnswers.length >= 1, `${filename}: missing federal.${key}.acceptedAnswers`);
  }
  check(data.federal?.supremeCourtJusticeCount === 9, `${filename}: supremeCourtJusticeCount must be 9`);

  // 50 states + DC
  check(Boolean(data.states), `${filename}: missing states map`);
  let totalSenators = 0;
  let totalApportioned = 0;
  for (const code of US_50_STATES) {
    const st = data.states[code];
    check(Boolean(st), `${filename}: missing state ${code}`);
    if (!st) continue;
    check(st.isState === true, `${filename}: ${code}.isState must be true`);
    check(typeof st.capital === "string" && st.capital.trim().length > 0, `${filename}: ${code} missing capital`);
    check(
      typeof st.governor?.name === "string" && st.governor.name.trim().length > 2 && st.governor.name !== "UNKNOWN",
      `${filename}: ${code} invalid governor "${st.governor?.name}"`
    );
    check(
      ["Democratic", "Republican", "Independent"].includes(st.governor?.party),
      `${filename}: ${code} invalid governor party "${st.governor?.party}"`
    );
    check(Array.isArray(st.senators) && st.senators.length === 2, `${filename}: ${code} must have strictly 2 senators, got ${st.senators?.length}`);
    if (st.senators?.length === 2) {
      check(st.senators[0].name !== st.senators[1].name, `${filename}: ${code} duplicate senators`);
      for (const sen of st.senators) {
        check(typeof sen.name === "string" && sen.name.trim().length > 2, `${filename}: ${code} invalid senator name`);
        check(typeof sen.bioguideId === "string" && sen.bioguideId.length > 0, `${filename}: ${code} senator missing bioguideId`);
        check(typeof sen.party === "string" && sen.party.length > 0, `${filename}: ${code} senator missing party`);
      }
      totalSenators += st.senators.length;
    }
    totalApportioned += st.houseDistrictCount || 0;
  }
  check(totalSenators === 100, `${filename}: expected strictly 100 U.S. Senators, got ${totalSenators}`);
  check(totalApportioned === 435, `${filename}: sum of state houseDistrictCount must equal 435, got ${totalApportioned}`);

  // DC checks
  const dc = data.states.DC;
  check(Boolean(dc) && dc.isState === false, `${filename}: missing DC entry`);
  check(dc?.governor === null && typeof dc?.governorUscisAnswer === "string", `${filename}: DC must have governor=null + USCIS answer`);
  check(dc?.capital === null && typeof dc?.capitalUscisAnswer === "string", `${filename}: DC must have capital=null + USCIS answer`);
  check(Array.isArray(dc?.senators) && dc.senators.length === 0, `${filename}: DC must have 0 senators`);
  check(typeof dc?.mayor?.name === "string" && dc.mayor.name.length > 2, `${filename}: DC missing mayor`);
  check(typeof dc?.delegate?.name === "string" && dc.delegate.name.length > 2, `${filename}: DC missing delegate`);

  // Territories checks
  for (const t of TERRITORY_CODES) {
    const entry = data.territories?.[t];
    check(Boolean(entry), `${filename}: missing territory ${t}`);
    check(typeof entry?.capital === "string" && entry.capital.length > 0, `${filename}: territory ${t} missing capital`);
    check(typeof entry?.governor?.name === "string" && entry.governor.name.length > 2, `${filename}: territory ${t} missing governor`);
    check(typeof entry?.delegate?.name === "string" && entry.delegate.name.length > 2, `${filename}: territory ${t} missing delegate`);
  }

  // 435 House Representatives map
  const houseKeys = Object.keys(data.houseRepresentatives || {});
  check(houseKeys.length === 435, `${filename}: expected strictly 435 House district entries, got ${houseKeys.length}`);
  let filled = 0;
  let vacant = 0;
  for (const key of houseKeys) {
    check(/^[A-Z]{2}-\d{2}$/.test(key), `${filename}: invalid House key format "${key}"`);
    const rep = data.houseRepresentatives[key];
    if (rep.status === "incumbent") {
      filled++;
      check(typeof rep.name === "string" && rep.name.trim().length > 2, `${filename}: ${key} incumbent missing name`);
      check(typeof rep.bioguideId === "string" && rep.bioguideId.length > 0, `${filename}: ${key} incumbent missing bioguideId`);
      check(typeof rep.party === "string" && rep.party.length > 0, `${filename}: ${key} incumbent missing party`);
    } else if (rep.status === "vacant") {
      vacant++;
      check(rep.name === null && typeof rep.vacancyNote === "string" && rep.vacancyNote.length > 10, `${filename}: ${key} vacant seat missing vacancyNote`);
    } else {
      check(false, `${filename}: ${key} unknown status "${rep.status}"`);
    }
  }
  check(filled + vacant === 435, `${filename}: filled (${filled}) + vacant (${vacant}) != 435`);
  check(filled >= 420, `${filename}: suspiciously low filled House seats (${filled})`);
  check(data.counts?.houseFilledSeats === filled && data.counts?.houseVacantSeats === vacant, `${filename}: counts mismatch`);

  // 6 nonvoting delegates
  const delKeys = Object.keys(data.territorialDelegates || {});
  check(delKeys.length === 6, `${filename}: expected 6 territorial/DC delegates, got ${delKeys.length}`);
}

function validateZipDistricts(data, officials) {
  const filename = "us-zip-districts.json";
  check(data.congressNumber >= 119, `${filename}: congressNumber must be >= 119`);
  check(typeof data.source?.url === "string" && data.source.url.includes("census.gov"), `${filename}: source.url must point to census.gov`);
  check(/^\d{4}-\d{2}-\d{2}T/.test(data.retrievedAt || ""), `${filename}: invalid retrievedAt`);
  check(Boolean(data.zips) && typeof data.zips === "object", `${filename}: missing zips map`);

  const validDistricts = new Set([
    ...Object.keys(officials.houseRepresentatives || {}),
    ...Object.keys(officials.territorialDelegates || {}),
  ]);

  const zipKeys = Object.keys(data.zips || {});
  check(zipKeys.length >= 33000, `${filename}: expected >= 33000 ZCTAs, got ${zipKeys.length}`);
  check(data.counts?.totalZips === zipKeys.length, `${filename}: counts.totalZips mismatch`);

  const coveredDistricts = new Set();
  const coveredStates = new Set();
  let splitCount = 0;
  let invalidZipFormat = 0;
  let invalidDistrictRef = 0;

  for (const zip of zipKeys) {
    if (!/^\d{5}$/.test(zip)) invalidZipFormat++;
    const parts = String(data.zips[zip]).split(",").filter(Boolean);
    if (parts.length === 0) invalidDistrictRef++;
    if (parts.length > 1) splitCount++;
    for (const d of parts) {
      if (!validDistricts.has(d)) invalidDistrictRef++;
      coveredDistricts.add(d);
      coveredStates.add(d.slice(0, 2));
    }
  }

  check(invalidZipFormat === 0, `${filename}: found ${invalidZipFormat} malformed ZIP keys`);
  check(invalidDistrictRef === 0, `${filename}: found ${invalidDistrictRef} district references missing from us-officials.json`);
  check(coveredDistricts.size === 441, `${filename}: expected all 441 districts covered, got ${coveredDistricts.size}`);
  check(coveredStates.size === 56, `${filename}: expected all 56 jurisdictions covered, got ${coveredStates.size}`);
  check(data.counts?.splitDistrictZips === splitCount, `${filename}: splitDistrictZips count mismatch`);

  // Spot-check key metro & special jurisdictions
  check(String(data.zips["90012"] || "").startsWith("CA-"), `${filename}: ZIP 90012 must map to CA`);
  check(data.zips["94102"] === "CA-11", `${filename}: ZIP 94102 must map to CA-11`);
  check(data.zips["20001"] === "DC-00", `${filename}: ZIP 20001 must map to DC-00`);
  check(data.zips["00901"] === "PR-00", `${filename}: ZIP 00901 must map to PR-00`);
  check(data.zips["99501"] === "AK-00", `${filename}: ZIP 99501 must map to AK-00`);
}

function parseCsv(text, filename) {
  // Match one complete field at the cursor. Only a quoted field can consume a line break.
  const field = /(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\n|$)/y;
  const rows = [];
  let row = [];
  if (text === "") return rows;
  while (true) {
    const match = field.exec(text);
    if (!match) {
      throw new Error(`${filename}: malformed CSV at record ${rows.length + 1}, field ${row.length + 1} (invalid quote or line ending)`);
    }
    row.push(match[1] === undefined ? match[2] : match[1].replaceAll('""', '"'));
    if (match[3] === ",") continue;
    rows.push(row);
    if (field.lastIndex === text.length) return rows;
    row = [];
  }
}

function validateCsv(tables) {
  assert.deepEqual(parseCsv('"a,b","c""d","e\r\nf"\n,', "CSV self-check"), [["a,b", 'c"d', "e\r\nf"], ["", ""]]);
  for (const malformed of ['a"b,c\n', '"a"b,c\n', '"a,b\n', 'a,b\rc,d\n']) {
    assert.throws(() => parseCsv(malformed, "CSV self-check"), /malformed CSV/);
  }
  for (const [name, [header, count, sourceCount]] of Object.entries(tables)) {
    const filename = `data/csv/${name}.csv`;
    const rows = parseCsv(readText(filename), filename);
    const columns = header.split(",");
    check(isDeepStrictEqual(rows[0], columns), `${filename}: expected header ${header}`);
    check(sourceCount === count, `${filename}: canonical source has ${sourceCount} rows, expected ${count}`);
    check(rows.length === sourceCount + 1, `${filename}: expected ${sourceCount} data rows, found ${rows.length - 1}`);
    for (let index = 1; index < rows.length; index++) {
      check(rows[index].length === columns.length, `${filename}: record ${index + 1} has ${rows[index].length} fields, expected ${columns.length}`);
    }
  }
}

function validateJsonl(name, expected) {
  const filename = `data/jsonl/${name}.jsonl`;
  const lines = readLfText(filename).split("\n");
  if (lines.at(-1) === "") lines.pop();
  check(lines.length === expected.length, `${filename}: expected ${expected.length} lines, got ${lines.length}`);
  for (const [index, line] of lines.entries()) {
    const label = `${filename}:${index + 1}`;
    const actual = parseJson(line, label);
    check(isDeepStrictEqual(actual, expected[index]), `${label}: record differs from canonical JSON`);
  }
}

function validateSchemas(sources) {
  for (const [name, sourceNames] of Object.entries(SCHEMA_SOURCES)) {
    const filename = `schemas/${name}.schema.json`;
    const schema = readJson(filename);
    const documents = sourceNames.map(source => sources[source]);
    const keys = new Set(documents.flatMap(Object.keys));
    check(schema.$schema === "https://json-schema.org/draft/2020-12/schema", `${filename}: expected JSON Schema Draft 2020-12`);
    check(schema.type === "object", `${filename}: expected top-level type object`);
    assert.ok(schema.properties && typeof schema.properties === "object" && !Array.isArray(schema.properties), `${filename}: missing properties object`);
    check(isDeepStrictEqual(new Set(Object.keys(schema.properties)), keys), `${filename}: properties must describe all and only the canonical top-level keys: ${[...keys].join(", ")}`);
    assert.ok(Array.isArray(schema.required) && schema.required.length > 0, `${filename}: expected a nonempty required array`);
    check(new Set(schema.required).size === schema.required.length, `${filename}: duplicate required key`);
    for (const key of schema.required) {
      check(typeof key === "string" && Object.hasOwn(schema.properties, key), `${filename}: undeclared required key "${key}"`);
      for (const source of sourceNames) {
        check(Object.hasOwn(sources[source], key), `${filename}: required key "${key}" missing in ${source}.json`);
      }
    }
  }
}

function listDataFiles(dir) {
  const files = [];
  for (const entry of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const relative = `${dir}/${entry.name}`;
    if (entry.isDirectory()) files.push(...listDataFiles(relative));
    else {
      assert.ok(entry.isFile(), `${relative}: expected a regular data file`);
      files.push(relative);
    }
  }
  return files;
}

function validateInventory(expectedPaths, tables) {
  const diskPaths = ["data/json", "data/csv", "data/jsonl"].flatMap(listDataFiles).sort();
  for (const file of diskPaths) check(expectedPaths.has(file), `${file}: unexpected data file on disk`);
  const disk = new Map();
  const expectedSums = [];
  for (const file of diskPaths) {
    const bytes = fs.readFileSync(path.join(ROOT, file));
    const hash = createHash("sha256").update(bytes).digest("hex");
    disk.set(file, { bytes: bytes.length, hash });
    expectedSums.push(`${hash}  ${file}`);
  }
  expectedSums.push(""); // The final checksum entry ends with LF.
  const actualSums = readLfText("SHA256SUMS.txt").split("\n");
  check(actualSums.length === expectedSums.length, "SHA256SUMS.txt: incorrect number of entries or missing final LF");
  for (const [index, line] of expectedSums.entries()) {
    check(actualSums[index] === line, `SHA256SUMS.txt:${index + 1}: expected ${line || "end of file"}`);
  }

  const manifest = parseJson(readLfText("datapackage.json"), "datapackage.json");
  check(manifest.profile === "data-package", "datapackage.json: mixed resources require the data-package profile");
  const { resources } = manifest;
  assert.ok(Array.isArray(resources), "datapackage.json: expected resources array");
  const declared = new Set();
  for (const [index, resource] of resources.entries()) {
    assert.ok(typeof resource?.path === "string", `datapackage.json: resource ${index + 1} must declare a file path`);
    const file = resource.path;
    const label = `datapackage.json: ${file}`;
    check(!declared.has(file), `${label}: duplicate resource`);
    declared.add(file);
    check(expectedPaths.has(file), `${label}: unexpected resource path`);
    if (!expectedPaths.has(file) || !disk.has(file)) continue;
    const { bytes, hash } = disk.get(file);
    check(resource.bytes === bytes, `${label}: bytes must be ${bytes}`);
    check(resource.hash === `sha256:${hash}`, `${label}: expected sha256:${hash}`);
    if (file.startsWith("data/csv/")) {
      const [header] = tables[path.posix.basename(file, ".csv")];
      const fields = resource.schema?.fields;
      check(Array.isArray(fields) && isDeepStrictEqual(fields.map(field => field?.name), header.split(",")), `${label}: schema.fields must match ${header}`);
    }
  }
  for (const file of expectedPaths) {
    check(disk.has(file), `${file}: missing data file`);
    check(declared.has(file), `datapackage.json: missing ${file}`);
  }
  const tabular = parseJson(readLfText("datapackage-tabular.json"), "datapackage-tabular.json");
  check(tabular.profile === "tabular-data-package", "datapackage-tabular.json: expected the tabular-data-package profile");
  check(isDeepStrictEqual(tabular.resources, resources.filter(resource => resource.path.startsWith("data/csv/"))),
    "datapackage-tabular.json: resources must match all 10 CSV descriptors in datapackage.json");
}

function main() {
  const sources = {};
  for (const name of Object.values(SCHEMA_SOURCES).flat()) {
    sources[name] = readJson(`data/json/${name}.json`);
  }
  const bank2025 = sources["uscis-2025-128"];
  const bank2008 = sources["uscis-2008-100"];
  const vocab = sources["uscis-reading-writing-vocab"];
  const rwSentences = sources["uscis-rw-sentences"];
  const officials = sources["us-officials"];
  const zipDistricts = sources["us-zip-districts"];

  validateCivicsBank(bank2025, {
    filename: "uscis-2025-128.json",
    expectedVersion: "2025",
    expectedCount: 128,
    expected6520: EXPECTED_6520_2025,
    expectedDynamicFields: [
      "us_senators",
      "us_representative",
      "speaker_of_house",
      "president",
      "vice_president",
      "chief_justice",
      "governor",
      "state_capital",
    ],
  });

  validateCivicsBank(bank2008, {
    filename: "uscis-2008-100.json",
    expectedVersion: "2008",
    expectedCount: 100,
    expected6520: EXPECTED_6520_2008,
    expectedDynamicFields: [
      "us_senators",
      "us_representative",
      "president",
      "vice_president",
      "chief_justice",
      "governor",
      "state_capital",
      "president_party",
      "speaker_of_house",
    ],
  });

  // Extra revision accuracy assertions
  const q100_2008 = bank2008.questions.find((q) => q.number === 100);
  check(q100_2008?.acceptedAnswers.includes("Juneteenth"), "uscis-2008-100.json Q100 must include Juneteenth (rev. 08/21)");
  const q39_2008 = bank2008.questions.find((q) => q.number === 39);
  check(q39_2008?.acceptedAnswers.includes("nine (9)"), "uscis-2008-100.json Q39 must include 'nine (9)'");
  const q126_2025 = bank2025.questions.find((q) => q.number === 126);
  check(q126_2025?.acceptedAnswers.includes("Juneteenth"), "uscis-2025-128.json Q126 must include Juneteenth");

  validateVocab(vocab);
  validateRwSentences(rwSentences, vocab);
  validateOfficials(officials);
  validateZipDistricts(zipDistricts, officials);

  // Cross-file federal consistency check
  const p2025 = bank2025.questions.find((q) => q.dynamicField === "president");
  check(
    p2025.acceptedAnswers.some((a) => a.includes(officials.federal.president.name.split(" ").pop())),
    "Cross-file mismatch: 2025 president answer does not match us-officials.json"
  );

  const questionHeader = "number,category,subcategory,question,accepted_answers,is_65_20_exempt,dynamic_field";
  const tables = {
    "uscis-2025-128": [questionHeader, 128, bank2025.questions.length],
    "uscis-2008-100": [questionHeader, 100, bank2008.questions.length],
    "us-officials-federal": ["field,office,name,accepted_answers,party,term_start,term_end,as_of_date", 6, Object.keys(officials.federal).length],
    "us-officials-states": ["code,name,jurisdiction_type,capital,governor_or_mayor,governor_party,senator_1,senator_1_party,senator_2,senator_2_party,house_district_count,delegate,uscis_notes,as_of_date", 56, Object.keys(officials.states).length + Object.keys(officials.territories).length],
    "us-officials-house": ["district,state,seat_type,status,name,party,bioguide_id,vacancy_note,as_of_date", 441, Object.keys(officials.houseRepresentatives).length + Object.keys(officials.territorialDelegates).length],
    "us-zip-districts": ["zip,districts,district_count,primary_state,is_split", 33791, Object.keys(zipDistricts.zips).length],
    "uscis-reading-vocab": ["category,word", 64, vocab.readingVocabulary.totalEntries],
    "uscis-writing-vocab": ["category,word", 75, vocab.writingVocabulary.totalEntries],
    "uscis-rw-sentences": ["id,topic,reading_sentence,writing_sentence,focus_words", 50, rwSentences.sentences.length],
    "n400-interview-vocabulary": ["term,plain_english_definition,interview_context", 40, vocab.n400HaveYouEverVocabulary.terms.length],
  };
  validateCsv(tables);

  const jsonl = {
    "uscis-2025-128": bank2025.questions.map(question => ({ ...question, version: bank2025.version })),
    "uscis-2008-100": bank2008.questions.map(question => ({ ...question, version: bank2008.version })),
    "uscis-rw-sentences": rwSentences.sentences,
  };
  for (const [name, records] of Object.entries(jsonl)) validateJsonl(name, records);
  validateSchemas(sources);
  const expectedPaths = new Set([
    ...Object.keys(sources).map(name => `data/json/${name}.json`),
    ...Object.keys(tables).map(name => `data/csv/${name}.csv`),
    ...Object.keys(jsonl).map(name => `data/jsonl/${name}.jsonl`),
  ]);
  validateInventory(expectedPaths, tables);

  if (failures.length > 0) {
    console.error(`\nVALIDATION FAILED (${failures.length} failure(s) out of ${checksRun} checks):`);
    for (const f of failures) {
      console.error(`  ✗ ${f}`);
    }
    process.exit(1);
  }

  console.log(`\nALL VALIDATION CHECKS PASSED (${checksRun}/${checksRun} checks)`);
  console.log(`  ✓ uscis-2025-128.json: ${bank2025.totalQuestions} questions, 20 65/20 exempt, 8 dynamic fields`);
  console.log(`  ✓ uscis-2008-100.json: ${bank2008.totalQuestions} questions, 20 65/20 exempt, 9 dynamic fields`);
  console.log(`  ✓ uscis-rw-sentences.json: ${rwSentences.totalSentences} unique pairs, all tokens in official vocabulary`);
  console.log(
    `  ✓ uscis-reading-writing-vocab.json: ${vocab.readingVocabulary.totalEntries} reading + ` +
      `${vocab.writingVocabulary.totalEntries} writing + ${vocab.n400HaveYouEverVocabulary.totalTerms} N-400 terms`
  );
  console.log(
    `  ✓ us-officials.json (as of ${officials.asOfDate}, ${officials.congressNumber}th Congress): ` +
      `50 states + DC + 5 territories, ${officials.counts.senators} Senators, ` +
      `${officials.counts.houseFilledSeats} filled + ${officials.counts.houseVacantSeats} vacant = ${officials.counts.houseApportionedDistricts} House districts, ` +
      `${officials.counts.nonvotingDelegates} delegates`
  );
  console.log(
    `  ✓ us-zip-districts.json: ${zipDistricts.counts.totalZips} ZCTAs (${zipDistricts.counts.splitDistrictZips} split), ` +
      `${zipDistricts.counts.districtsCovered}/441 districts across ${zipDistricts.counts.jurisdictionsCovered} jurisdictions`
  );
  console.log(`  ✓ 10 CSV tables, 3 JSONL exports, 5 schemas; ${expectedPaths.size} resources verified against the manifests and SHA256SUMS.txt`);
}

try {
  main();
} catch (error) {
  console.error(`VALIDATION FAILED: ${error.message}`);
  process.exitCode = 1;
}
