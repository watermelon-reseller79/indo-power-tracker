import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type PowerPlant = {
  id: number;
  name: string;
  province: string | null;
  fuel_type: string | null;
  capacity_mw: number | null;
  status: string | null;
  latitude: number | null;
  longitude: number | null;
  operator: string | null;
  has_data_issue: boolean;
};

export type DataSource = "live" | "fallback";

export type LoadResult = {
  plants: PowerPlant[];
  dataSource: DataSource;
  errorMessage?: string;
};

const PAGE_SIZE = 1000;
const TIMEOUT_MS = 6000;
const COLUMNS =
  "id,name,province,fuel_type,capacity_mw,status,latitude,longitude,operator,has_data_issue";

const toNumber = (value: unknown): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
};

const toText = (value: unknown): string | null => {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text === "" ? null : text;
};

// Keep kinds stable even if PostgREST returns numeric or boolean as strings.
const normalize = (row: Record<string, unknown>): PowerPlant => ({
  id: Number(row.id),
  name: toText(row.name) ?? "Unknown plant",
  province: toText(row.province),
  fuel_type: toText(row.fuel_type),
  capacity_mw: toNumber(row.capacity_mw),
  status: toText(row.status),
  latitude: toNumber(row.latitude),
  longitude: toNumber(row.longitude),
  operator: toText(row.operator),
  has_data_issue:
    row.has_data_issue === true || row.has_data_issue === "true" || row.has_data_issue === 1,
});

// One client for the whole module. Creating a client per call starts extra
// auth instances and logs "Multiple GoTrueClient instances".
let supabaseClient: SupabaseClient | null = null;

async function getClient(): Promise<SupabaseClient> {
  if (supabaseClient) return supabaseClient;

  // Public keys only. The secret key must never reach browser code.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    throw new Error(
      "Supabase public env vars are missing (NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY).",
    );
  }

  supabaseClient = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  return supabaseClient;
}

async function fetchLiveRows(signal: AbortSignal): Promise<PowerPlant[]> {
  const supabase = await getClient();

  const all: PowerPlant[] = [];
  let from = 0;

  // Supabase caps API responses at 1,000 rows; page until the table ends.
  for (;;) {
    const to = from + PAGE_SIZE - 1;
    const { data, error } = await supabase
      .from("power_plants")
      .select(COLUMNS)
      .order("id", { ascending: true })
      .range(from, to)
      .abortSignal(signal);

    if (error) throw new Error(error.message);

    const rows = (data ?? []).map((row) => normalize(row as Record<string, unknown>));
    all.push(...rows);

    if (rows.length < PAGE_SIZE) break;
    from += rows.length;
  }

  if (all.length === 0) throw new Error("Supabase returned 0 rows.");
  return all;
}

async function fetchFallbackRows(): Promise<PowerPlant[]> {
  const response = await fetch("/fallback_plants.json", { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Fallback file failed to load (HTTP ${response.status}).`);
  }
  const rows = (await response.json()) as Record<string, unknown>[];
  return rows.map(normalize);
}

export async function loadPlants(): Promise<LoadResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const plants = await fetchLiveRows(controller.signal);
    return { plants, dataSource: "live" };
  } catch (error) {
    const reason =
      error instanceof Error
        ? error.name === "AbortError"
          ? `Supabase request timed out after ${TIMEOUT_MS / 1000}s.`
          : error.message
        : "Unknown Supabase error.";

    try {
      const plants = await fetchFallbackRows();
      return { plants, dataSource: "fallback", errorMessage: reason };
    } catch (fallbackError) {
      const fallbackReason =
        fallbackError instanceof Error ? fallbackError.message : "Unknown fallback error.";
      return {
        plants: [],
        dataSource: "fallback",
        errorMessage: `${reason} Fallback also failed: ${fallbackReason}`,
      };
    }
  } finally {
    clearTimeout(timer);
  }
}
