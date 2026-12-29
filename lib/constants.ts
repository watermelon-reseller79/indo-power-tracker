// Shared map colours and validation rules.

export const FUEL_COLORS: Record<string, string> = {
  Coal: "#94a3b8",
  Gas: "#f59e0b",
  Solar: "#fbbf24",
  Wind: "#38bdf8",
  Hydro: "#3b82f6",
  Geothermal: "#f472b6",
  Biomass: "#4ade80",
  Diesel: "#ef4444",
  Other: "#a78bfa",
};

export const FUEL_ORDER = [
  "Coal",
  "Gas",
  "Solar",
  "Wind",
  "Hydro",
  "Geothermal",
  "Biomass",
  "Diesel",
  "Other",
];

export const RENEWABLE_FUELS = new Set(["Solar", "Wind", "Hydro", "Geothermal", "Biomass"]);

export const STATUS_ORDER = [
  "Operating",
  "Construction",
  "Committed",
  "Planned",
  "Proposed",
  "Study",
];

// Rough Indonesia bounding box, matching scripts/ingest.mjs.
export const INDONESIA_BOUNDS = {
  minLat: -11.5,
  maxLat: 6.5,
  minLon: 94.5,
  maxLon: 141.5,
};

export const fuelColor = (fuel: string | null | undefined): string =>
  (fuel && FUEL_COLORS[fuel]) || FUEL_COLORS.Other;

export const hasValidCoords = (
  lat: number | null | undefined,
  lon: number | null | undefined,
): boolean =>
  typeof lat === "number" &&
  typeof lon === "number" &&
  Number.isFinite(lat) &&
  Number.isFinite(lon) &&
  lat >= INDONESIA_BOUNDS.minLat &&
  lat <= INDONESIA_BOUNDS.maxLat &&
  lon >= INDONESIA_BOUNDS.minLon &&
  lon <= INDONESIA_BOUNDS.maxLon;

export const formatCapacity = (mw: number): string => {
  if (mw >= 1000) return `${(mw / 1000).toFixed(1)} GW`;
  if (mw >= 10) return `${Math.round(mw)} MW`;
  return `${mw.toFixed(1)} MW`;
};

export const formatNumber = (value: number): string =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value);

export const formatMw = (value: number | null): string =>
  value == null ? "—" : `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(value)} MW`;
