#!/usr/bin/env node
// Rebuild from the six checked-in snapshots; --check only compares bytes.
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const data = new Map();
const tables = new Map();

function source(name) {
  const file = `data/json/${name}.json`;
  const bytes = fs.readFileSync(path.join(root, file));
  data.set(file, bytes);
  return JSON.parse(bytes.toString("utf8"));
}

function csvField(value) {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function csv(name, header, rows) {
  const columns = header.split(",");
  const lines = rows.map((row) => {
    if (row.length !== columns.length) throw new Error(`${name}: invalid row width`);
    return row.map(csvField).join(",");
  });
  const file = `data/csv/${name}.csv`;
  data.set(file, Buffer.from([header, ...lines].join("\n") + "\n"));
  tables.set(file, columns);
}

function jsonl(name, records) {
  data.set(`data/jsonl/${name}.jsonl`, Buffer.from(records.map((r) => JSON.stringify(r)).join("\n") + "\n"));
}

function civics(name, bank) {
  csv(name, "number,category,subcategory,question,accepted_answers,is_65_20_exempt,dynamic_field",
    bank.questions.map((q) => [
      q.number, q.category, q.subcategory, q.question, q.acceptedAnswers.join(" | "), q.is6520Exempt, q.dynamicField,
    ]));
  jsonl(name, bank.questions.map((q) => ({ version: bank.version, ...q })));
}

function officialsTables({ federal, asOfDate, states, territories, houseRepresentatives, territorialDelegates }) {
  const offices = [
    ["president", "President", federal.president],
    ["vice_president", "Vice President", federal.vicePresident],
    ["president_party", "President's political party", federal.presidentParty],
    ["speaker_of_house", "Speaker of the House", federal.speakerOfHouse],
    ["chief_justice", "Chief Justice of the United States", federal.chiefJustice],
    ["supreme_court_justice_count", "Number of Supreme Court justices", { name: federal.supremeCourtJusticeCount }],
  ];
  csv("us-officials-federal", "field,office,name,accepted_answers,party,term_start,term_end,as_of_date",
    offices.map(([field, office, entry]) => [
      field, office, entry.name, entry.acceptedAnswers?.join(" | "), entry.party,
      entry.termStart, entry.termEnd, asOfDate,
    ]));

  const stateCodes = Object.keys(states).filter((code) => code !== "DC").sort();
  const jurisdictions = [...stateCodes.map((code) => states[code]), states.DC,
    ...Object.keys(territories).sort().map((code) => territories[code])];
  csv("us-officials-states",
    "code,name,jurisdiction_type,capital,governor_or_mayor,governor_party,senator_1,senator_1_party,senator_2,senator_2_party,house_district_count,delegate,uscis_notes,as_of_date",
    jurisdictions.map((j) => {
      const executive = j.governor ?? j.mayor;
      const [first, second] = j.senators;
      const notes = [j.governorUscisAnswer, j.capitalUscisAnswer, j.senatorsUscisAnswer].filter(Boolean);
      return [
        j.code, j.name, j.jurisdictionType ?? "state", j.capital, executive?.name, executive?.party,
        first?.name, first?.party, second?.name, second?.party, j.houseDistrictCount ?? 0,
        j.delegate?.name, notes.join(" | "), asOfDate,
      ];
    }));

  const seats = { ...houseRepresentatives, ...territorialDelegates };
  csv("us-officials-house", "district,state,seat_type,status,name,party,bioguide_id,vacancy_note,as_of_date",
    Object.keys(seats).sort().map((district) => {
      const seat = seats[district];
      return [
        district, seat.state ?? seat.jurisdiction, seat.votingMember ? "voting" : "nonvoting",
        seat.status, seat.name, seat.party, seat.bioguideId, seat.vacancyNote, asOfDate,
      ];
    }));
}

const fieldTypes = {
  number: "integer", is_65_20_exempt: "boolean", is_split: "boolean", district_count: "integer",
  house_district_count: "integer", as_of_date: "date", term_start: "date", term_end: "date",
};
const fieldDescriptions = {
  accepted_answers: 'Source answer variants, separated by " | " when present.',
  focus_words: 'Vocabulary entries separated by " | ".',
  house_district_count: "Number of apportioned voting House districts.",
  governor_party: "Party of the governor, or of the mayor for D.C.",
  uscis_notes: 'Jurisdiction-specific answers from the snapshot, separated by " | ".',
  districts: "Comma-separated district codes in source overlap order.",
  primary_state: "Jurisdiction of the first district in source overlap order.",
  zip: "Five-digit Census ZIP Code Tabulation Area identifier, including leading zeros.",
};

function resource(file, hash) {
  const format = path.extname(file).slice(1);
  const name = path.basename(file, `.${format}`);
  const columns = tables.get(file);
  const result = {
    name: `${name}-${format}`,
    profile: columns ? "tabular-data-resource" : "data-resource",
    path: file,
    format,
    mediatype: { csv: "text/csv", json: "application/json", jsonl: "application/x-ndjson" }[format],
    encoding: "utf-8",
    bytes: data.get(file).length,
    hash: `sha256:${hash}`,
  };
  if (columns) {
    result.schema = {
      fields: columns.map((name) => ({
        name,
        type: fieldTypes[name] ?? "string",
        ...(fieldDescriptions[name] && { description: fieldDescriptions[name] }),
      })),
    };
  }
  return result;
}

function build() {
  const bank2025 = source("uscis-2025-128");
  const bank2008 = source("uscis-2008-100");
  const officials = source("us-officials");
  const zipDistricts = source("us-zip-districts");
  const vocab = source("uscis-reading-writing-vocab");
  const sentences = source("uscis-rw-sentences").sentences;

  civics("uscis-2025-128", bank2025);
  civics("uscis-2008-100", bank2008);
  officialsTables(officials);
  const { zips } = zipDistricts;
  csv("us-zip-districts", "zip,districts,district_count,primary_state,is_split", Object.keys(zips).sort().map((zip) => {
    const districts = zips[zip].split(",");
    return [zip, zips[zip], districts.length, districts[0].slice(0, 2), districts.length > 1];
  }));
  for (const [name, section] of [["reading", vocab.readingVocabulary], ["writing", vocab.writingVocabulary]]) {
    csv(`uscis-${name}-vocab`, "category,word",
      section.categories.flatMap(({ category, words }) => words.map((word) => [category, word])));
  }
  csv("uscis-rw-sentences", "id,topic,reading_sentence,writing_sentence,focus_words",
    sentences.map((s) => [s.id, s.topic, s.readingSentence, s.writingSentence, s.focusWords.join(" | ")]));
  jsonl("uscis-rw-sentences", sentences);
  csv("n400-interview-vocabulary", "term,plain_english_definition,interview_context",
    vocab.n400HaveYouEverVocabulary.terms.map((t) => [t.term, t.plainEnglishDefinition, t.interviewContext]));

  const resources = [];
  const checksums = [];
  const outputs = new Map();
  for (const file of [...data.keys()].sort()) {
    const bytes = data.get(file);
    const hash = createHash("sha256").update(bytes).digest("hex");
    resources.push(resource(file, hash));
    checksums.push(`${hash}  ${file}`);
    if (!file.startsWith("data/json/")) outputs.set(file, bytes);
  }
  outputs.set("SHA256SUMS.txt", Buffer.from(checksums.join("\n") + "\n"));

  const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  const descriptor = {
    profile: "data-package",
    name: pkg.name,
    title: "USCIS Naturalization Civics Test (2025 & 2008), Live U.S. Officials & ZIP-to-District Open Dataset",
    version: pkg.version,
    homepage: "https://github.com/ByKite/uscis-civics-test-dataset",
    licenses: [{ name: pkg.license, path: "https://creativecommons.org/publicdomain/zero/1.0/" }],
    sources: [
      { title: `USCIS ${bank2025.formNumber}, 2025 Civics Test`, path: bank2025.officialSourceUrl },
      { title: `USCIS 2008 Civics Test, ${bank2008.revision}`, path: bank2008.officialSourceUrl },
      ...[vocab.readingVocabulary, vocab.writingVocabulary].map((v) => ({ title: `USCIS ${v.title}`, path: v.officialSourceUrl })),
      { title: "USCIS Test Updates", path: officials.sources.uscisTestUpdates.url },
      { title: "unitedstates/congress-legislators", path: officials.sources.congressLegislators.repository },
      { title: "List of current United States governors", path: officials.sources.stateGovernors.url },
      { title: "Mayor of the District of Columbia", path: "https://en.wikipedia.org/wiki/Mayor_of_the_District_of_Columbia" },
      { title: zipDistricts.source.name, path: zipDistricts.source.url },
    ],
    contributors: [{ title: "CivicsTutor", path: "https://civicstutor.com", role: "maintainer" }],
    resources,
  };
  const tabular = { ...descriptor, profile: "tabular-data-package", resources: resources.filter((r) => r.format === "csv") };
  for (const [file, contents] of [["datapackage.json", descriptor], ["datapackage-tabular.json", tabular]]) {
    outputs.set(file, Buffer.from(JSON.stringify(contents, null, 2) + "\n"));
  }
  return outputs;
}

function run() {
  const args = process.argv.slice(2);
  const checkOnly = args.length === 1 && args[0] === "--check";
  if (args.length && !checkOnly) throw new Error("Usage: node scripts/build-exports.mjs [--check]");
  const outputs = build();
  const problems = [];
  for (const dir of ["data/json", "data/csv", "data/jsonl"]) {
    const fullDir = path.join(root, dir);
    if (!fs.existsSync(fullDir)) continue;
    for (const name of fs.readdirSync(fullDir).sort()) {
      if (!data.has(`${dir}/${name}`)) problems.push(`Unexpected: ${dir}/${name}`);
    }
  }
  if (problems.length && !checkOnly) throw new Error(problems.join("\n"));

  for (const [file, bytes] of outputs) {
    const dest = path.join(root, file);
    const exists = fs.existsSync(dest);
    if (exists && fs.readFileSync(dest).equals(bytes)) continue;
    if (checkOnly) {
      problems.push(`${exists ? "Drifted" : "Missing"}: ${file}`);
      continue;
    }
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    const temp = `${dest}.${randomUUID()}.tmp`;
    try {
      fs.writeFileSync(temp, bytes, { flag: "wx" });
      fs.renameSync(temp, dest);
    } finally {
      fs.rmSync(temp, { force: true });
    }
  }
  if (problems.length) throw new Error(problems.join("\n"));
  console.log(`${checkOnly ? "Verified" : "Built"} 10 CSVs, 3 JSONL files, 2 package descriptors and SHA-256 checksums for ${data.size} resources.`);
}

try {
  run();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
