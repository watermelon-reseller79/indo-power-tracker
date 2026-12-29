// ETL: data/raw/*.csv -> public/fallback_plants.json -> Supabase power_plants
// Run with: npm run ingest

import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parse } from "csv-parse/sync";
import dotenv from "dotenv";
import { createClient } from "@supabase/supabase-js";

// Explicit .env.local path: plain dotenv.config() reads .env, not .env.local.
dotenv.config({ path: ".env.local" });

const RAW_DIR = path.join("data", "raw");
const EXISTING_CSV = path.join(RAW_DIR, "existing_generators.csv");
const PLANNED_CSV = path.join(RAW_DIR, "ruptl_generators.csv");
const FALLBACK_JSON = path.join("public", "fallback_plants.json");
const TABLE = "power_plants";
const CHUNK_SIZE = 500;

// Rough Indonesia bounds (lat/lon), used to flag suspicious coordinates.
const BOUNDS = { minLat: -11.5, maxLat: 6.5, minLon: 94.5, maxLon: 141.5 };

// Source "technology" codes -> fuel_type labels.
const FUEL_MAP = {
  COAL: "Coal",
  GT: "Gas",
  GE: "Gas",
  CCGT: "Gas",
  PLTG: "Gas",
  PLTGU: "Gas",
  PLTMG: "Gas",
  PV: "Solar",
  PV_ROOFTOP: "Solar",
  PV_BESS: "Solar",
  PLTS: "Solar",
  WIND: "Wind",
  WIND_BESS: "Wind",
  PLTB: "Wind",
  HYDRO: "Hydro",
  MINIHYDRO: "Hydro",
  PSH: "Hydro",
  PLTA: "Hydro",
  PLTM: "Hydro",
  PLTA_PS: "Hydro",
  PLTAL: "Hydro",
  GEO: "Geothermal",
  PLTP: "Geothermal",
  BIOMASS: "Biomass",
  BIOGAS: "Biomass",
  PLTBM: "Biomass",
  PLTBG: "Biomass",
  WASTE: "Biomass",
  PLTSA: "Biomass",
  DIESEL: "Diesel",
  PLTD: "Diesel",
  OTHER: "Other",
  IMPORT: "Other",
  IMPOR: "Other",
  NUCLEAR: "Other",
  PLTN: "Other",
  OCEAN: "Other",
  BESS: "Other",
};

// Planned-status labels are kept as-is; these fix casing and catch variants.
const STATUS_MAP = {
  STUDY: "Study",
  CONSTRUCTION: "Construction",
  PLANNED: "Planned",
  COMMITTED: "Committed",
  PROPOSED: "Proposed",
  OPERATING: "Operating",
  OPERATION: "Operating",
};

const clean = (value) => (value == null ? "" : String(value).trim());

const parseNumber = (value) => {
  const text = clean(value).replace(/[\s,]/g, "");
  if (text === "" || !/^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(text)) {
    return null;
  }
  const num = Number(text);
  return Number.isFinite(num) ? num : null;
};

const fuelType = (row) => {
  const tech = clean(row.technology).toUpperCase();
  if (tech && FUEL_MAP[tech]) return FUEL_MAP[tech];
  const type = clean(row.type).toUpperCase();
  if (type && FUEL_MAP[type]) return FUEL_MAP[type];
  return "Other";
};

const validCoords = (lat, lon) =>
  lat != null &&
  lon != null &&
  lat >= BOUNDS.minLat &&
  lat <= BOUNDS.maxLat &&
  lon >= BOUNDS.minLon &&
  lon <= BOUNDS.maxLon;

const readCsv = (file) => {
  if (!fs.existsSync(file)) {
    throw new Error(`Missing CSV file: ${file}`);
  }
  return parse(fs.readFileSync(file), {
    columns: true,
    skip_empty_lines: true,
    bom: true,
    relax_column_count: true,
  });
};

const mapRow = (row, isPlanned) => {
  const capacity = parseNumber(row.capacity_mw);
  const latitude = parseNumber(row.lat);
  const longitude = parseNumber(row.lon);
  const operator = clean(row.operator ?? row.developer);

  const status = isPlanned
    ? STATUS_MAP[clean(row.status).toUpperCase()] || clean(row.status) || "Planned"
    : "Operating";

  const badCoords = !validCoords(latitude, longitude);
  const badCapacity = capacity == null;

  return {
    name: clean(row.name) || "Unknown plant",
    province: clean(row.province) || null,
    fuel_type: fuelType(row),
    capacity_mw: capacity,
    status,
    latitude,
    longitude,
    operator: operator || null,
    has_data_issue: badCoords || badCapacity,
    _badCoords: badCoords,
    _badCapacity: badCapacity,
  };
};

const run = async () => {
  // 1-3: load, map, standardize
  const existingRows = readCsv(EXISTING_CSV);
  const plannedRows = readCsv(PLANNED_CSV);

  const mapped = [
    ...existingRows.map((r) => mapRow(r, false)),
    ...plannedRows.map((r) => mapRow(r, true)),
  ];

  // 6: fallback JSON with sequential ids for the DB shape (id is stripped on insert)
  const plants = mapped.map((row, index) => ({
    id: index + 1,
    name: row.name,
    province: row.province,
    fuel_type: row.fuel_type,
    capacity_mw: row.capacity_mw,
    status: row.status,
    latitude: row.latitude,
    longitude: row.longitude,
    operator: row.operator,
    has_data_issue: row.has_data_issue,
  }));

  fs.mkdirSync(path.dirname(FALLBACK_JSON), { recursive: true });
  fs.writeFileSync(FALLBACK_JSON, JSON.stringify(plants, null, 2) + "\n");
  console.log(`Wrote ${plants.length} rows to ${FALLBACK_JSON}`);

  // Summary before the network step, so it is printed even if Supabase fails.
  const totalMw = plants.reduce((sum, p) => sum + (p.capacity_mw ?? 0), 0);
  const badCoordsCount = mapped.filter((r) => r._badCoords).length;
  const badCapacityCount = mapped.filter((r) => r._badCapacity).length;
  const issueCount = plants.filter((p) => p.has_data_issue).length;

  console.log("");
  console.log("Parse summary");
  console.log(`  ${path.basename(EXISTING_CSV)}: ${existingRows.length} rows`);
  console.log(`  ${path.basename(PLANNED_CSV)}: ${plannedRows.length} rows`);
  console.log(`  Total rows: ${plants.length}`);
  console.log(`  Total capacity: ${totalMw.toFixed(2)} MW`);
  console.log(`  has_data_issue = true: ${issueCount}`);
  console.log(`    missing/invalid coordinates: ${badCoordsCount}`);
  console.log(`    missing/invalid capacity: ${badCapacityCount}`);

  // 7: env check, same keys as the app
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  const missing = [
    !url && "NEXT_PUBLIC_SUPABASE_URL",
    !secretKey && "SUPABASE_SECRET_KEY",
  ].filter(Boolean);

  if (missing.length > 0) {
    console.error("");
    console.error(`ERROR: missing ${missing.join(", ")} in .env.local.`);
    console.error("Copy .env.local.example to .env.local and fill in the values.");
    console.error(`The JSON fallback was written, but nothing was sent to Supabase.`);
    process.exit(1);
  }

  const supabase = createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Clear existing rows so a re-run does not duplicate data.
  // bigserial ids are positive, so this is a full-table filter.
  const { error: deleteError } = await supabase
    .from(TABLE)
    .delete()
    .gte("id", 0);
  if (deleteError) {
    throw new Error(`Delete failed: ${deleteError.message}`);
  }

  // Never send the manual id: bigserial must generate it.
  const insertRows = plants.map((row) => {
    const copy = { ...row };
    delete copy.id;
    return copy;
  });

  let inserted = 0;
  for (let i = 0; i < insertRows.length; i += CHUNK_SIZE) {
    const chunk = insertRows.slice(i, i + CHUNK_SIZE);
    const { error } = await supabase.from(TABLE).insert(chunk);
    if (error) {
      throw new Error(`Insert failed at rows ${i + 1}-${i + chunk.length}: ${error.message}`);
    }
    inserted += chunk.length;
    console.log(`  Inserted ${inserted}/${insertRows.length}`);
  }

  console.log("");
  console.log(`Inserted ${inserted} rows into ${TABLE}.`);
};

export { mapRow, parseNumber, validCoords, fuelType };

// Only run the pipeline when the file is executed, not when imported for tests.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run().catch((error) => {
    console.error(`ERROR: ${error.message}`);
    process.exit(1);
  });
}
