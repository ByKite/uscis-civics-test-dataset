#!/usr/bin/env node
/**
 * uscis-civics-test-dataset — U.S. Census 2020 ZCTA5 to 119th Congressional District sync
 *
 * Source (public domain, U.S. Census Bureau):
 *   https://www2.census.gov/geo/docs/maps-data/data/rel2020/cd-sld/tab20_cd11920_zcta520_natl.txt
 *
 * Input for district validation: data/json/us-officials.json
 * Output: data/json/us-zip-districts.json
 * Usage from the repository root: node scripts/sync-zip-districts.mjs [--local <path>]
 *
 * Rules:
 *   - Maps every 5-digit ZCTA5 to one or more Congressional District codes ("CA-34", "AK-00", "DC-00", "PR-00", ...),
 *     ordered by descending land-area overlap (AREALAND_PART).
 *   - Filters out microscopic GIS polygon boundary slivers (< 1% of ZCTA land area) when a larger overlap exists,
 *     so clean residential ZIPs are not falsely flagged as split districts.
 *   - Supports `--local <path>` to rebuild deterministically from archived Census TXT without re-downloading.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUT_PATH = path.resolve(__dirname, "../data/json/us-zip-districts.json");
const OFFICIALS_PATH = path.resolve(__dirname, "../data/json/us-officials.json");

const CENSUS_URL =
  "https://www2.census.gov/geo/docs/maps-data/data/rel2020/cd-sld/tab20_cd11920_zcta520_natl.txt";

const FIPS_TO_USPS = {
  "01": "AL", "02": "AK", "04": "AZ", "05": "AR", "06": "CA",
  "08": "CO", "09": "CT", "10": "DE", "11": "DC", "12": "FL",
  "13": "GA", "15": "HI", "16": "ID", "17": "IL", "18": "IN",
  "19": "IA", "20": "KS", "21": "KY", "22": "LA", "23": "ME",
  "24": "MD", "25": "MA", "26": "MI", "27": "MN", "28": "MS",
  "29": "MO", "30": "MT", "31": "NE", "32": "NV", "33": "NH",
  "34": "NJ", "35": "NM", "36": "NY", "37": "NC", "38": "ND",
  "39": "OH", "40": "OK", "41": "OR", "42": "PA", "44": "RI",
  "45": "SC", "46": "SD", "47": "TN", "48": "TX", "49": "UT",
  "50": "VT", "51": "VA", "53": "WA", "54": "WV", "55": "WI",
  "56": "WY", "60": "AS", "66": "GU", "69": "MP", "72": "PR",
  "78": "VI",
};

const NONVOTING_DELEGATE_CODES = new Set(["DC", "AS", "GU", "MP", "PR", "VI"]);

function parseArgs(argv) {
  const idx = argv.indexOf("--local");
  if (idx >= 0 && argv[idx + 1]) {
    return { localPath: path.resolve(argv[idx + 1]) };
  }
  return { localPath: null };
}

async function loadRawText(localPath) {
  if (localPath) {
    console.log(`Reading local Census relationship file: ${localPath}`);
    return fs.readFileSync(localPath, "utf-8");
  }
  console.log(`Fetching Census ZCTA5->CD119 relationship file from ${CENSUS_URL}...`);
  const res = await fetch(CENSUS_URL, {
    headers: { "User-Agent": "CivicsTutorZipSync/1.0 (https://civicstutor.com)" },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${CENSUS_URL}`);
  }
  return res.text();
}

function normalizeDistrictCode(geoidCd119) {
  if (!geoidCd119 || geoidCd119.length !== 4) return null;
  const fips = geoidCd119.slice(0, 2);
  const distRaw = geoidCd119.slice(2, 4);
  const usps = FIPS_TO_USPS[fips];
  if (!usps) return null;
  if (distRaw === "ZZ") return null; // Unassigned water-only area
  if (distRaw === "98" || NONVOTING_DELEGATE_CODES.has(usps)) {
    return `${usps}-00`;
  }
  if (!/^\d{2}$/.test(distRaw)) return null;
  return `${usps}-${distRaw}`;
}

async function main() {
  const { localPath } = parseArgs(process.argv.slice(2));
  const raw = await loadRawText(localPath);
  const officials = JSON.parse(fs.readFileSync(OFFICIALS_PATH, "utf-8"));
  const validDistricts = new Set([
    ...Object.keys(officials.houseRepresentatives || {}),
    ...Object.keys(officials.territorialDelegates || {}),
  ]);

  const lines = raw.split(/\r?\n/);
  const header = lines[0].replace(/^\uFEFF/, "").split("|");
  const idxCd = header.indexOf("GEOID_CD119_20");
  const idxZip = header.indexOf("GEOID_ZCTA5_20");
  const idxLandPart = header.indexOf("AREALAND_PART");
  const idxWaterPart = header.indexOf("AREAWATER_PART");

  if (idxCd < 0 || idxZip < 0 || idxLandPart < 0 || idxWaterPart < 0) {
    throw new Error(`Unexpected Census header columns: ${header.join(", ")}`);
  }

  /** @type {Map<string, Map<string, { land: number, water: number }>>} */
  const byZip = new Map();

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    const cols = line.split("|");
    const zip = (cols[idxZip] || "").trim();
    if (!/^\d{5}$/.test(zip)) continue;

    const district = normalizeDistrictCode((cols[idxCd] || "").trim());
    if (!district) continue;
    if (!validDistricts.has(district)) {
      throw new Error(`District ${district} from Census file not present in us-officials.json`);
    }

    const land = Number(cols[idxLandPart] || "0") || 0;
    const water = Number(cols[idxWaterPart] || "0") || 0;
    if (land <= 0 && water <= 0) continue;

    let distMap = byZip.get(zip);
    if (!distMap) {
      distMap = new Map();
      byZip.set(zip, distMap);
    }
    const prev = distMap.get(district) || { land: 0, water: 0 };
    distMap.set(district, { land: prev.land + land, water: prev.water + water });
  }

  const sortedZips = Array.from(byZip.keys()).sort();
  /** @type {Record<string, string>} */
  const zips = {};
  const coveredDistricts = new Set();
  const coveredStates = new Set();
  let splitZipCount = 0;

  for (const zip of sortedZips) {
    const entries = Array.from(byZip.get(zip).entries()).map(([code, area]) => ({
      code,
      land: area.land,
      water: area.water,
    }));

    const totalLand = entries.reduce((sum, e) => sum + e.land, 0);
    let kept;
    if (totalLand > 0) {
      entries.sort((a, b) => b.land - a.land || b.water - a.water || a.code.localeCompare(b.code));
      // Filter negligible <1% boundary slivers while always keeping the top district
      kept = entries.filter((e, idx) => idx === 0 || e.land / totalLand >= 0.01);
    } else {
      entries.sort((a, b) => b.water - a.water || a.code.localeCompare(b.code));
      kept = [entries[0]];
    }

    const codes = kept.map((e) => e.code);
    for (const c of codes) {
      coveredDistricts.add(c);
      coveredStates.add(c.slice(0, 2));
    }
    if (codes.length > 1) splitZipCount++;
    zips[zip] = codes.join(",");
  }

  const retrievedAt = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  const payload = {
    source: {
      name: "U.S. Census Bureau 2020 ZCTA5 to 119th Congressional District Relationship File",
      url: CENSUS_URL,
      license: "Public Domain (17 U.S.C. § 105)",
    },
    congressNumber: 119,
    retrievedAt,
    counts: {
      totalZips: sortedZips.length,
      singleDistrictZips: sortedZips.length - splitZipCount,
      splitDistrictZips: splitZipCount,
      districtsCovered: coveredDistricts.size,
      jurisdictionsCovered: coveredStates.size,
    },
    zips,
  };

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  // Compact output keeps mobile bundle footprint ~520KB raw (~85KB gzipped)
  fs.writeFileSync(OUT_PATH, JSON.stringify(payload) + "\n", "utf-8");

  const sizeKb = (fs.statSync(OUT_PATH).size / 1024).toFixed(1);
  console.log(`Successfully wrote ${OUT_PATH} (${sizeKb} KB)`);
  console.log(
    `Summary: ${payload.counts.totalZips} ZCTAs (${payload.counts.singleDistrictZips} single-district, ` +
      `${payload.counts.splitDistrictZips} split), ${payload.counts.districtsCovered} districts across ` +
      `${payload.counts.jurisdictionsCovered} jurisdictions.`
  );
}

main().catch((err) => {
  console.error("sync-zip-districts failed:", err);
  process.exit(1);
});
