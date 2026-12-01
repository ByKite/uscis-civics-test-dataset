#!/usr/bin/env node
/**
 * uscis-civics-test-dataset — U.S. officials sync
 *
 * Pulls live incumbent U.S. officials from open-source / public sources:
 *   1. Congress (100 U.S. Senators, voting Representatives, 6 nonvoting Delegates) &
 *      Executive (President, Vice President) from github.com/unitedstates/congress-legislators
 *   2. Official USCIS Test Updates page (Speaker of the House, Chief Justice, President, VP, Party)
 *      from https://www.uscis.gov/citizenship/find-study-materials-and-resources/check-for-test-updates
 *   3. Incumbent 50 State Governors, 5 Territorial Governors, and D.C. Mayor via Wikipedia MediaWiki API
 *      (List_of_current_United_States_governors citing NGA Roster + Mayor_of_the_District_of_Columbia)
 *
 * Output: data/json/us-officials.json
 * Usage from the repository root: node scripts/sync-officials.mjs
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUT_PATH = path.resolve(__dirname, "../data/json/us-officials.json");

const UA_BROWSER =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const UA_WIKI =
  "CivicsTutorOfficialsSync/1.0 (https://civicstutor.com; official-data-sync)";

const URLS = {
  legislatorsJson:
    "https://unitedstates.github.io/congress-legislators/legislators-current.json",
  executiveJson:
    "https://unitedstates.github.io/congress-legislators/executive.json",
  congressCommitApi:
    "https://api.github.com/repos/unitedstates/congress-legislators/commits/main",
  uscisTestUpdates:
    "https://www.uscis.gov/citizenship/find-study-materials-and-resources/check-for-test-updates",
  wikiGovernorsParse:
    "https://en.wikipedia.org/w/api.php?action=parse&page=List_of_current_United_States_governors&prop=wikitext|revid&format=json",
  wikiGovernorsRev:
    "https://en.wikipedia.org/w/api.php?action=query&titles=List_of_current_United_States_governors&prop=revisions&rvprop=ids|timestamp&format=json",
  wikiDcMayorParse:
    "https://en.wikipedia.org/w/api.php?action=parse&page=Mayor_of_the_District_of_Columbia&prop=wikitext&section=0&format=json",
};

// 50 U.S. States: USPS code, full name, official state capital, and 2020-census House apportionment (435 seats total)
const STATES_META = [
  { code: "AL", name: "Alabama", capital: "Montgomery", districts: 7 },
  { code: "AK", name: "Alaska", capital: "Juneau", districts: 1 },
  { code: "AZ", name: "Arizona", capital: "Phoenix", districts: 9 },
  { code: "AR", name: "Arkansas", capital: "Little Rock", districts: 4 },
  { code: "CA", name: "California", capital: "Sacramento", districts: 52 },
  { code: "CO", name: "Colorado", capital: "Denver", districts: 8 },
  { code: "CT", name: "Connecticut", capital: "Hartford", districts: 5 },
  { code: "DE", name: "Delaware", capital: "Dover", districts: 1 },
  { code: "FL", name: "Florida", capital: "Tallahassee", districts: 28 },
  { code: "GA", name: "Georgia", capital: "Atlanta", districts: 14 },
  { code: "HI", name: "Hawaii", capital: "Honolulu", districts: 2 },
  { code: "ID", name: "Idaho", capital: "Boise", districts: 2 },
  { code: "IL", name: "Illinois", capital: "Springfield", districts: 17 },
  { code: "IN", name: "Indiana", capital: "Indianapolis", districts: 9 },
  { code: "IA", name: "Iowa", capital: "Des Moines", districts: 4 },
  { code: "KS", name: "Kansas", capital: "Topeka", districts: 4 },
  { code: "KY", name: "Kentucky", capital: "Frankfort", districts: 6 },
  { code: "LA", name: "Louisiana", capital: "Baton Rouge", districts: 6 },
  { code: "ME", name: "Maine", capital: "Augusta", districts: 2 },
  { code: "MD", name: "Maryland", capital: "Annapolis", districts: 8 },
  { code: "MA", name: "Massachusetts", capital: "Boston", districts: 9 },
  { code: "MI", name: "Michigan", capital: "Lansing", districts: 13 },
  { code: "MN", name: "Minnesota", capital: "Saint Paul", districts: 8 },
  { code: "MS", name: "Mississippi", capital: "Jackson", districts: 4 },
  { code: "MO", name: "Missouri", capital: "Jefferson City", districts: 8 },
  { code: "MT", name: "Montana", capital: "Helena", districts: 2 },
  { code: "NE", name: "Nebraska", capital: "Lincoln", districts: 3 },
  { code: "NV", name: "Nevada", capital: "Carson City", districts: 4 },
  { code: "NH", name: "New Hampshire", capital: "Concord", districts: 2 },
  { code: "NJ", name: "New Jersey", capital: "Trenton", districts: 12 },
  { code: "NM", name: "New Mexico", capital: "Santa Fe", districts: 3 },
  { code: "NY", name: "New York", capital: "Albany", districts: 26 },
  { code: "NC", name: "North Carolina", capital: "Raleigh", districts: 14 },
  { code: "ND", name: "North Dakota", capital: "Bismarck", districts: 1 },
  { code: "OH", name: "Ohio", capital: "Columbus", districts: 15 },
  { code: "OK", name: "Oklahoma", capital: "Oklahoma City", districts: 5 },
  { code: "OR", name: "Oregon", capital: "Salem", districts: 6 },
  { code: "PA", name: "Pennsylvania", capital: "Harrisburg", districts: 17 },
  { code: "RI", name: "Rhode Island", capital: "Providence", districts: 2 },
  { code: "SC", name: "South Carolina", capital: "Columbia", districts: 7 },
  { code: "SD", name: "South Dakota", capital: "Pierre", districts: 1 },
  { code: "TN", name: "Tennessee", capital: "Nashville", districts: 9 },
  { code: "TX", name: "Texas", capital: "Austin", districts: 38 },
  { code: "UT", name: "Utah", capital: "Salt Lake City", districts: 4 },
  { code: "VT", name: "Vermont", capital: "Montpelier", districts: 1 },
  { code: "VA", name: "Virginia", capital: "Richmond", districts: 11 },
  { code: "WA", name: "Washington", capital: "Olympia", districts: 10 },
  { code: "WV", name: "West Virginia", capital: "Charleston", districts: 2 },
  { code: "WI", name: "Wisconsin", capital: "Madison", districts: 8 },
  { code: "WY", name: "Wyoming", capital: "Cheyenne", districts: 1 },
];

const TERRITORIES_META = [
  { code: "AS", name: "American Samoa", capital: "Pago Pago" },
  { code: "GU", name: "Guam", capital: "Hagåtña" },
  { code: "MP", name: "Northern Mariana Islands", capital: "Saipan" },
  { code: "PR", name: "Puerto Rico", capital: "San Juan" },
  { code: "VI", name: "U.S. Virgin Islands", capital: "Charlotte Amalie" },
];

async function fetchJson(url, userAgent = UA_WIKI) {
  const res = await fetch(url, {
    headers: { "User-Agent": userAgent, Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  return res.json();
}

async function fetchText(url, userAgent = UA_BROWSER) {
  const res = await fetch(url, {
    headers: {
      "User-Agent": userAgent,
      Accept: "text/html,application/xhtml+xml,*/*;q=0.8",
    },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  return res.text();
}

function formatLegislatorName(nameObj) {
  if (nameObj.official_full) return nameObj.official_full.trim();
  return [nameObj.first, nameObj.middle, nameObj.last, nameObj.suffix]
    .filter(Boolean)
    .join(" ")
    .trim();
}

function normalizeParty(raw) {
  if (!raw) return "Unknown";
  const lower = raw.toLowerCase();
  if (lower.includes("republican")) return "Republican";
  if (lower.includes("democrat")) return "Democratic";
  if (lower.includes("independent")) return "Independent";
  return raw.trim();
}

function parseWikiGovernorRows(sectionText) {
  const results = {};
  const rows = sectionText.split(/\n\|-/);
  for (const rawRow of rows.slice(2)) {
    const row = rawRow.includes("|}") ? rawRow.split("|}")[0] : rawRow;
    if (!row.trim()) continue;

    // Jurisdiction name from [[Governor of ...|Name]]
    const stMatch =
      row.match(
        /\[\[Governor of (?:the State of |the Commonwealth of |the )?([^|\]]+)\|([^\]]+)\]\]/i
      ) || row.match(/\[\[Governor of (?:the )?([^|\]]+)\]\]/i);
    if (!stMatch) continue;
    const jurisdictionName = (stMatch[2] || stMatch[1]).trim();

    // Governor name from {{sortname|First|Last|...}} OR ! scope="row" | [[Full Name]]
    let fullName = null;
    const sortMatch = row.match(
      /\{\{sortname\|([^|{}]+)\|([^|{}]+)(?:\|([^|{}]+))?/i
    );
    if (sortMatch) {
      const first = sortMatch[1].trim();
      const last = sortMatch[2].trim();
      const third = sortMatch[3] ? sortMatch[3].trim() : "";
      fullName = third && !third.includes("=") ? third : `${first} ${last}`;
    } else {
      const rowHeaderMatch = row.match(
        /!\s*scope="row"\s*\|\s*\[\[([^|\]]+)(?:\|([^\]]+))?\]\]/i
      );
      if (rowHeaderMatch) {
        fullName = (rowHeaderMatch[2] || rowHeaderMatch[1]).trim();
      }
    }
    if (!fullName) {
      throw new Error(`Could not parse governor name for ${jurisdictionName}`);
    }

    let party = "Unknown";
    if (/Republican Party|Republican\]\]/i.test(row)) party = "Republican";
    else if (/Democratic Party|Democratic\]\]|Democratic–Farmer–Labor/i.test(row))
      party = "Democratic";
    else if (/Independent/i.test(row)) party = "Independent";

    const dtsMatch = row.match(/\{\{dts\|(\d{4})\|(\d{1,2})\|(\d{1,2})\}\}/i);
    const termStart = dtsMatch
      ? `${dtsMatch[1]}-${String(dtsMatch[2]).padStart(2, "0")}-${String(dtsMatch[3]).padStart(2, "0")}`
      : null;

    results[jurisdictionName.toLowerCase()] = {
      name: fullName,
      party,
      termStart,
    };
  }
  return results;
}

function parseWikiDcMayor(wikitext) {
  const incMatch = wikitext.match(
    /\|\s*incumbent\s*=\s*\[\[([^|\]]+)(?:\|([^\]]+))?\]\]/i
  );
  const sinceMatch = wikitext.match(/\|\s*incumbent_since\s*=\s*([^\n<]+)/i);
  const name = incMatch ? (incMatch[2] || incMatch[1]).trim() : null;
  if (!name) {
    throw new Error("Could not parse incumbent Mayor of Washington, D.C.");
  }
  const sinceRaw = sinceMatch ? sinceMatch[1].trim() : null;
  let termStart = null;
  if (sinceRaw) {
    const parsed = Date.parse(sinceRaw);
    if (!Number.isNaN(parsed)) {
      termStart = new Date(parsed).toISOString().slice(0, 10);
    }
  }
  return { name, party: "Democratic", termStart };
}

function stripHtmlToLines(html) {
  const mainMatch = html.match(/<main[\s\S]*?<\/main>/i);
  const body = mainMatch ? mainMatch[0] : html;
  const cleaned = body
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, "\n")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#039;|&#39;/g, "'")
    .replace(/&rsquo;/g, "’")
    .replace(/&quot;/g, '"');
  return cleaned
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

function parseUscisTestUpdates(html) {
  const lines = stripHtmlToLines(html);
  const idx2025 = lines.findIndex((l) =>
    l.includes("Civics Test (2025 Naturalization Civics Test) Updates")
  );
  const section = idx2025 >= 0 ? lines.slice(idx2025) : lines;

  function extractAnswersAfter(prefix, stopPrefixes) {
    const startIdx = section.findIndex((l) => l.startsWith(prefix));
    if (startIdx < 0) return [];
    const answers = [];
    for (let i = startIdx + 1; i < section.length; i++) {
      const line = section[i];
      if (
        stopPrefixes.some((p) => line.startsWith(p)) ||
        /^\d+\.\s+/.test(line) ||
        line === "Last Reviewed/Updated:"
      ) {
        break;
      }
      if (line === "*" || line === "?") continue;
      answers.push(line);
    }
    return answers;
  }

  const lastReviewedIdx = lines.findIndex((l) => l === "Last Reviewed/Updated:");
  const lastReviewed =
    lastReviewedIdx >= 0 && lines[lastReviewedIdx + 1]
      ? lines[lastReviewedIdx + 1]
      : null;

  return {
    lastReviewed,
    speakerAnswers: extractAnswersAfter(
      "30. What is the name of the Speaker of the House of Representatives now?",
      ["38."]
    ),
    presidentAnswers: extractAnswersAfter(
      "38. What is the name of the President of the United States now?",
      ["39."]
    ),
    vicePresidentAnswers: extractAnswersAfter(
      "39. What is the name of the Vice President of the United States now?",
      ["57."]
    ),
    chiefJusticeAnswers: extractAnswersAfter(
      "57. Who is the Chief Justice of the United States now",
      ["61."]
    ),
  };
}

function computeCongressNumber(isoDate) {
  // 119th Congress: 2025-01-03 to 2027-01-03; 120th: 2027-01-03 to 2029-01-03
  const [y, m, d] = isoDate.split("-").map(Number);
  const effectiveYear = m === 1 && d < 3 ? y - 1 : y;
  return Math.floor((effectiveYear - 1789) / 2) + 1;
}

async function main() {
  console.log("Fetching live open-source & official U.S. officials datasets...");
  const [
    legislators,
    executives,
    congressCommit,
    uscisHtml,
    wikiGovParse,
    wikiGovRev,
    wikiDcParse,
  ] = await Promise.all([
    fetchJson(URLS.legislatorsJson),
    fetchJson(URLS.executiveJson),
    fetchJson(URLS.congressCommitApi),
    fetchText(URLS.uscisTestUpdates),
    fetchJson(URLS.wikiGovernorsParse),
    fetchJson(URLS.wikiGovernorsRev),
    fetchJson(URLS.wikiDcMayorParse),
  ]);

  const retrievedAt = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  const asOfDate = retrievedAt.slice(0, 10);
  const congressNumber = computeCongressNumber(asOfDate);

  // 1. Parse Executive (President & Vice President)
  const currentPrez = executives
    .map((e) => ({ person: e, term: e.terms[e.terms.length - 1] }))
    .filter((x) => x.term.type === "prez" && x.term.start <= asOfDate && x.term.end >= asOfDate)
    .pop();
  const currentVp = executives
    .map((e) => ({ person: e, term: e.terms[e.terms.length - 1] }))
    .filter((x) => x.term.type === "viceprez" && x.term.start <= asOfDate && x.term.end >= asOfDate)
    .pop();
  if (!currentPrez || !currentVp) {
    throw new Error("Could not determine incumbent President or Vice President from executive.json");
  }

  // 2. Parse USCIS Test Updates page (Speaker, Chief Justice, accepted variations)
  const uscisUpdates = parseUscisTestUpdates(uscisHtml);

  // 3. Parse Governors (50 States + 5 Territories) & D.C. Mayor from Wikipedia API
  const wt = wikiGovParse.parse.wikitext["*"];
  const stateSecStart = wt.indexOf("==State governors==");
  const terrSecStart = wt.indexOf("==Territory governors==", stateSecStart);
  const stateSection = wt.slice(stateSecStart, terrSecStart);
  const terrEndCandidates = [
    wt.indexOf("==Federal district", terrSecStart),
    wt.indexOf("==See also", terrSecStart),
    wt.indexOf("==Notes", terrSecStart),
  ].filter((i) => i > terrSecStart);
  const terrSecEnd =
    terrEndCandidates.length > 0 ? Math.min(...terrEndCandidates) : wt.length;
  const terrSection = wt.slice(terrSecStart, terrSecEnd);

  const stateGovernors = parseWikiGovernorRows(stateSection);
  const terrGovernors = parseWikiGovernorRows(terrSection);
  const dcMayor = parseWikiDcMayor(wikiDcParse.parse.wikitext["*"]);

  const wikiPages = wikiGovRev?.query?.pages || {};
  const wikiPageObj = Object.values(wikiPages)[0] || {};
  const wikiRev = (wikiPageObj.revisions && wikiPageObj.revisions[0]) || {};

  // 4. Organize Congress Legislators (Senators, House Representatives, Delegates)
  const senatorsByState = Object.fromEntries(STATES_META.map((s) => [s.code, []]));
  const repsByKey = {};
  const delegatesByKey = {};
  let speakerRecord = null;

  const speakerPrimaryName = uscisUpdates.speakerAnswers[0] || "Mike Johnson";

  for (const leg of legislators) {
    const term = leg.terms[leg.terms.length - 1];
    const fullName = formatLegislatorName(leg.name);
    const bioguideId = leg.id?.bioguide || null;
    const party = normalizeParty(term.party);

    if (term.type === "sen") {
      if (!senatorsByState[term.state]) {
        throw new Error(`Unexpected senator state: ${term.state}`);
      }
      senatorsByState[term.state].push({
        name: fullName,
        firstName: leg.name.first,
        lastName: leg.name.last,
        party,
        bioguideId,
        senatorClass: term.class ?? null,
        termStart: term.start,
        termEnd: term.end,
      });
    } else if (term.type === "rep") {
      const distNum = Number(term.district);
      const distKey = `${term.state}-${String(distNum).padStart(2, "0")}`;
      const isTerritoryOrDc = !STATES_META.some((s) => s.code === term.state);

      if (isTerritoryOrDc) {
        delegatesByKey[distKey] = {
          jurisdiction: term.state,
          district: distNum,
          districtLabel: term.state === "PR" ? "Resident Commissioner" : "Delegate (At-Large)",
          votingMember: false,
          status: "incumbent",
          name: fullName,
          firstName: leg.name.first,
          lastName: leg.name.last,
          party,
          bioguideId,
          termStart: term.start,
          termEnd: term.end,
        };
      } else {
        const meta = STATES_META.find((s) => s.code === term.state);
        const isAtLarge = meta.districts === 1;
        repsByKey[distKey] = {
          state: term.state,
          district: distNum,
          districtLabel: isAtLarge ? "At-Large" : `District ${distNum}`,
          isAtLarge,
          votingMember: true,
          status: "incumbent",
          name: fullName,
          firstName: leg.name.first,
          lastName: leg.name.last,
          party,
          bioguideId,
          termStart: term.start,
          termEnd: term.end,
        };

        // Match incumbent Speaker of the House by last name + first name / nickname
        if (
          speakerPrimaryName.toLowerCase().includes(leg.name.last.toLowerCase()) &&
          (speakerPrimaryName.toLowerCase().includes(leg.name.first.toLowerCase()) ||
            (leg.name.nickname &&
              speakerPrimaryName
                .toLowerCase()
                .includes(leg.name.nickname.toLowerCase())))
        ) {
          speakerRecord = {
            name: speakerPrimaryName,
            officialFull: fullName,
            party,
            state: term.state,
            district: distNum,
            bioguideId,
          };
        }
      }
    }
  }

  // Sort senators deterministically per state by senatorClass then lastName
  for (const st of Object.keys(senatorsByState)) {
    senatorsByState[st].sort(
      (a, b) =>
        (a.senatorClass || 9) - (b.senatorClass || 9) ||
        a.lastName.localeCompare(b.lastName)
    );
  }

  // Ensure ALL 435 apportioned House seats exist (explicitly recording any active vacancies)
  const houseRepresentatives = {};
  let filledHouseSeats = 0;
  let vacantHouseSeats = 0;
  for (const st of STATES_META) {
    const districts =
      st.districts === 1
        ? [0]
        : Array.from({ length: st.districts }, (_, i) => i + 1);
    for (const d of districts) {
      const key = `${st.code}-${String(d).padStart(2, "0")}`;
      if (repsByKey[key]) {
        houseRepresentatives[key] = repsByKey[key];
        filledHouseSeats++;
      } else {
        vacantHouseSeats++;
        houseRepresentatives[key] = {
          state: st.code,
          district: d,
          districtLabel: st.districts === 1 ? "At-Large" : `District ${d}`,
          isAtLarge: st.districts === 1,
          votingMember: true,
          status: "vacant",
          name: null,
          firstName: null,
          lastName: null,
          party: null,
          bioguideId: null,
          termStart: null,
          termEnd: null,
          vacancyNote: `Seat vacant as of ${asOfDate} (${congressNumber}th Congress). Re-run scripts/sync-officials.mjs after the seat is filled or the next Congress convenes.`,
        };
      }
    }
  }

  // 5. Build states map (50 states + DC)
  const states = {};
  for (const st of STATES_META) {
    const gov = stateGovernors[st.name.toLowerCase()];
    if (!gov) {
      throw new Error(`Missing governor for state ${st.name}`);
    }
    states[st.code] = {
      code: st.code,
      name: st.name,
      isState: true,
      capital: st.capital,
      governor: gov,
      senators: senatorsByState[st.code],
      houseDistrictCount: st.districts,
    };
  }

  // Add District of Columbia with explicit USCIS rules
  states.DC = {
    code: "DC",
    name: "District of Columbia",
    isState: false,
    jurisdictionType: "federal_district",
    capital: null,
    capitalUscisAnswer: "D.C. is not a state and does not have a capital.",
    governor: null,
    governorUscisAnswer: "D.C. does not have a governor.",
    mayor: dcMayor,
    senators: [],
    senatorsUscisAnswer: "D.C. has no U.S. senators.",
    delegate: delegatesByKey["DC-00"] || null,
    houseDistrictCount: 0,
  };

  // 6. Build territories map (AS, GU, MP, PR, VI)
  const territories = {};
  for (const t of TERRITORIES_META) {
    const gov = terrGovernors[t.name.toLowerCase()] || null;
    territories[t.code] = {
      code: t.code,
      name: t.name,
      isState: false,
      jurisdictionType: "territory",
      capital: t.capital,
      governor: gov,
      senators: [],
      senatorsUscisAnswer: `${t.name} has no U.S. senators.`,
      delegate: delegatesByKey[`${t.code}-00`] || null,
    };
  }

  const prezParty = normalizeParty(currentPrez.term.party);
  const prezFull = formatLegislatorName(currentPrez.person.name);
  const vpFull =
    uscisUpdates.vicePresidentAnswers[0] ||
    formatLegislatorName(currentVp.person.name);
  const cjPrimary = uscisUpdates.chiefJusticeAnswers[1] || uscisUpdates.chiefJusticeAnswers[0] || "John G. Roberts, Jr.";

  const payload = {
    asOfDate,
    retrievedAt,
    congressNumber,
    congressSessionNote: `Incumbent federal, state, D.C., and territorial officials serving as of ${asOfDate} (${congressNumber}th U.S. Congress). Note: Candidates elected in the Nov 3, 2026 general election take office on their constitutional inauguration dates (Dec 7, 2026 for Alaska & Hawaii governors; Jan 2, 2027 for D.C. Mayor; Jan 3, 2027 for the 120th U.S. Congress and incoming Speaker of the House; Jan 2027 for newly elected state governors). Re-run scripts/sync-officials.mjs after each transition date.`,
    sources: {
      congressLegislators: {
        url: URLS.legislatorsJson,
        repository: "https://github.com/unitedstates/congress-legislators",
        commitSha: congressCommit.sha,
        commitDate: congressCommit.commit?.committer?.date || null,
      },
      executiveBranch: {
        url: URLS.executiveJson,
        repository: "https://github.com/unitedstates/congress-legislators",
      },
      uscisTestUpdates: {
        url: URLS.uscisTestUpdates,
        lastReviewed: uscisUpdates.lastReviewed,
      },
      stateGovernors: {
        url: "https://en.wikipedia.org/wiki/List_of_current_United_States_governors",
        apiUrl: URLS.wikiGovernorsParse,
        revisionId: wikiRev.revid || wikiGovParse.parse.revid,
        revisionTimestamp: wikiRev.timestamp || null,
        underlyingReference: "National Governors Association (nga.org) Roster",
      },
    },
    upcomingSyncMilestones: [
      {
        date: "2026-12-07",
        event: "Alaska & Hawaii gubernatorial inaugurations (AK governor transition to Jonathan Kreiss-Tomkins; HI re-inauguration)",
        affectedFields: ["governor"],
      },
      {
        date: "2027-01-02",
        event: "District of Columbia Mayoral inauguration",
        affectedFields: ["dc_mayor"],
      },
      {
        date: "2027-01-03",
        event: "120th U.S. Congress convenes — new Senators, House Representatives, Delegates, and Speaker of the House sworn in",
        affectedFields: ["us_senators", "us_representative", "speaker_of_house"],
      },
      {
        date: "2027-01-20",
        event: "January 2027 U.S. state gubernatorial inaugurations complete across remaining states",
        affectedFields: ["governor"],
      },
    ],
    counts: {
      states: STATES_META.length,
      federalDistricts: 1,
      territories: TERRITORIES_META.length,
      senators: Object.values(senatorsByState).reduce((s, arr) => s + arr.length, 0),
      houseApportionedDistricts: Object.keys(houseRepresentatives).length,
      houseFilledSeats: filledHouseSeats,
      houseVacantSeats: vacantHouseSeats,
      nonvotingDelegates: Object.keys(delegatesByKey).length,
    },
    federal: {
      president: {
        name: prezFull,
        acceptedAnswers:
          uscisUpdates.presidentAnswers.length > 0
            ? uscisUpdates.presidentAnswers
            : [prezFull, currentPrez.person.name.last],
        party: prezParty,
        termStart: currentPrez.term.start,
        termEnd: currentPrez.term.end,
      },
      vicePresident: {
        name: vpFull,
        acceptedAnswers:
          uscisUpdates.vicePresidentAnswers.length > 0
            ? uscisUpdates.vicePresidentAnswers
            : [vpFull, currentVp.person.name.last],
        party: normalizeParty(currentVp.term.party),
        termStart: currentVp.term.start,
        termEnd: currentVp.term.end,
      },
      presidentParty: {
        name: prezParty,
        acceptedAnswers: [prezParty, `${prezParty} Party`, `${prezParty} (Party)`],
      },
      speakerOfHouse: {
        name: speakerRecord ? speakerRecord.name : speakerPrimaryName,
        acceptedAnswers:
          uscisUpdates.speakerAnswers.length > 0
            ? uscisUpdates.speakerAnswers
            : [speakerPrimaryName],
        party: speakerRecord ? speakerRecord.party : "Republican",
        state: speakerRecord ? speakerRecord.state : null,
        district: speakerRecord ? speakerRecord.district : null,
        bioguideId: speakerRecord ? speakerRecord.bioguideId : null,
        congressNumber,
      },
      chiefJustice: {
        name: cjPrimary,
        acceptedAnswers:
          uscisUpdates.chiefJusticeAnswers.length > 0
            ? uscisUpdates.chiefJusticeAnswers
            : ["John Roberts", "John G. Roberts, Jr.", "Roberts"],
        appointedDate: "2005-09-29",
      },
      supremeCourtJusticeCount: 9,
    },
    states,
    territories,
    houseRepresentatives,
    territorialDelegates: delegatesByKey,
  };

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(payload, null, 2) + "\n", "utf-8");

  console.log(`Successfully wrote ${OUT_PATH}`);
  console.log(
    `Summary: ${payload.counts.states} states + DC, ${payload.counts.senators} Senators, ` +
      `${payload.counts.houseFilledSeats}/${payload.counts.houseApportionedDistricts} voting House seats ` +
      `(${payload.counts.houseVacantSeats} vacant), ${payload.counts.nonvotingDelegates} delegates.`
  );
  console.log(
    `Federal: President=${payload.federal.president.name}, VP=${payload.federal.vicePresident.name}, ` +
      `Speaker=${payload.federal.speakerOfHouse.name}, Chief Justice=${payload.federal.chiefJustice.name}`
  );
}

main().catch((err) => {
  console.error("sync-officials failed:", err);
  process.exit(1);
});
