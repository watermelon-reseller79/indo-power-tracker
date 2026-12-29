"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  AlertTriangle,
  BarChart3,
  Database,
  Gauge,
  Leaf,
  Loader2,
  Map as MapIcon,
  Menu,
  Zap,
} from "lucide-react";
import type { PowerPlant } from "@/lib/plants";
import { loadPlants } from "@/lib/plants";
import {
  FUEL_ORDER,
  RENEWABLE_FUELS,
  STATUS_ORDER,
  formatCapacity,
  formatNumber,
} from "@/lib/constants";
import FiltersSidebar, { EMPTY_FILTERS, type FilterState } from "@/components/filters-sidebar";
import ChartsPanel from "@/components/charts-panel";
import DataQuality from "@/components/data-quality";

// MapLibre needs the browser (WebGL + window), so load it only on the client.
const MapPanel = dynamic(() => import("@/components/map-panel"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[420px] w-full items-center justify-center rounded-xl border border-slate-800 bg-slate-900/60 text-xs text-slate-500 md:h-[520px]">
      Loading map…
    </div>
  ),
});

type Tab = "map" | "quality";

const orderBy = (values: Iterable<string>, preferred: string[]): string[] => {
  const unique = [...new Set(values)];
  return unique.sort((a, b) => {
    const ia = preferred.indexOf(a);
    const ib = preferred.indexOf(b);
    if (ia !== -1 || ib !== -1) {
      return (ia === -1 ? preferred.length : ia) - (ib === -1 ? preferred.length : ib);
    }
    return a.localeCompare(b);
  });
};

export default function Dashboard() {
  const [plants, setPlants] = useState<PowerPlant[]>([]);
  const [dataSource, setDataSource] = useState<"live" | "fallback" | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("map");
  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadPlants().then((result) => {
      if (cancelled) return;
      setPlants(result.plants);
      setDataSource(result.dataSource);
      setErrorMessage(result.errorMessage);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const options = useMemo(
    () => ({
      provinces: orderBy(
        plants.map((p) => p.province).filter((v): v is string => Boolean(v)),
        [],
      ),
      fuels: orderBy(
        plants.map((p) => p.fuel_type).filter((v): v is string => Boolean(v)),
        FUEL_ORDER,
      ),
      statuses: orderBy(
        plants.map((p) => p.status).filter((v): v is string => Boolean(v)),
        STATUS_ORDER,
      ),
    }),
    [plants],
  );

  const filtered = useMemo(() => {
    const query = filters.query.trim().toLowerCase();
    return plants.filter((plant) => {
      if (
        query &&
        !plant.name.toLowerCase().includes(query) &&
        !(plant.operator ?? "").toLowerCase().includes(query)
      ) {
        return false;
      }
      if (filters.provinces.length && !filters.provinces.includes(plant.province ?? "")) return false;
      if (filters.fuels.length && !filters.fuels.includes(plant.fuel_type ?? "")) return false;
      if (filters.statuses.length && !filters.statuses.includes(plant.status ?? "")) return false;
      return true;
    });
  }, [plants, filters]);

  const stats = useMemo(() => {
    let totalMw = 0;
    let renewableMw = 0;
    for (const plant of filtered) {
      const mw = plant.capacity_mw ?? 0;
      totalMw += mw;
      if (plant.fuel_type && RENEWABLE_FUELS.has(plant.fuel_type)) renewableMw += mw;
    }
    const renewableShare = totalMw > 0 ? (renewableMw / totalMw) * 100 : 0;
    return { totalMw, renewableShare };
  }, [filtered]);

  const allMw = useMemo(
    () => plants.reduce((sum, plant) => sum + (plant.capacity_mw ?? 0), 0),
    [plants],
  );

  return (
    <div className="flex min-h-screen bg-slate-950 text-slate-200">
      <FiltersSidebar
        filters={filters}
        onChange={setFilters}
        onReset={() => setFilters(EMPTY_FILTERS)}
        provinces={options.provinces}
        fuels={options.fuels}
        statuses={options.statuses}
        filteredCount={filtered.length}
        totalCount={plants.length}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-slate-800 bg-slate-950/90 backdrop-blur">
          <div className="flex flex-wrap items-center gap-3 px-4 py-3 md:px-6">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-slate-700 p-2 text-slate-300 hover:border-slate-500 lg:hidden"
              aria-label="Open filters"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0 flex-1">
              <h1 className="flex items-center gap-2 text-base font-semibold tracking-tight text-white md:text-lg">
                <Zap className="h-4 w-4 text-emerald-400" />
                Indonesia Power Intelligence
              </h1>
              <p className="truncate text-xs text-slate-500">
                {loading
                  ? "Loading plant data…"
                  : `${formatNumber(plants.length)} plants · ${formatCapacity(allMw)} total capacity · ${formatNumber(filtered.length)} in view`}
              </p>
            </div>
            {!loading && dataSource === "live" && (
              <span className="flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Live DB
              </span>
            )}
            {!loading && dataSource === "fallback" && (
              <span
                title={errorMessage ?? "Using the bundled fallback dataset."}
                className="flex cursor-help items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-400"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                Offline Backup Mode
              </span>
            )}
          </div>

          <nav className="flex gap-1 px-4 md:px-6">
            <TabButton active={tab === "map"} onClick={() => setTab("map")} icon={<MapIcon className="h-3.5 w-3.5" />}>
              Live Grid Map
            </TabButton>
            <TabButton
              active={tab === "quality"}
              onClick={() => setTab("quality")}
              icon={<BarChart3 className="h-3.5 w-3.5" />}
            >
              Data Quality &amp; Export
            </TabButton>
          </nav>
        </header>

        <main className="flex-1 space-y-5 px-4 py-5 md:px-6">
          {loading ? (
            <div className="flex items-center gap-2 py-20 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Connecting to Supabase, fallback activates after 6s…
            </div>
          ) : (
            <>
              {dataSource === "fallback" && errorMessage && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-4 py-2.5 text-xs text-amber-300">
                  <span className="font-semibold">Fallback active:</span> {errorMessage}
                </div>
              )}

              {tab === "map" && (
                <>
                  <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <KpiCard
                      label="Total Plants"
                      value={formatNumber(filtered.length)}
                      hint="Active filter"
                      icon={<Database className="h-3.5 w-3.5 text-sky-400" />}
                    />
                    <KpiCard
                      label="Total Capacity (MW)"
                      value={formatNumber(stats.totalMw)}
                      hint={formatCapacity(stats.totalMw)}
                      icon={<Gauge className="h-3.5 w-3.5 text-amber-400" />}
                    />
                    <KpiCard
                      label="Renewable Share (%)"
                      value={`${stats.renewableShare.toFixed(1)}%`}
                      hint="Solar, Wind, Hydro, Geothermal, Biomass"
                      icon={<Leaf className="h-3.5 w-3.5 text-emerald-400" />}
                    />
                  </section>

                  <MapPanel plants={filtered} />

                  <ChartsPanel plants={filtered} />
                </>
              )}

              {/* Remount on filter change so the table page resets to 1. */}
              {tab === "quality" && (
                <DataQuality key={JSON.stringify(filters)} plants={filtered} />
              )}
            </>
          )}
        </main>

        <footer className="border-t border-slate-800 px-4 py-3 text-[11px] text-slate-500 md:px-6">
          Data: Indonesia Power Map
        </footer>
      </div>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
        active
          ? "border-emerald-400 text-emerald-400"
          : "border-transparent text-slate-400 hover:text-slate-200"
      }`}
    >
      {icon}
      {children}
    </button>
  );
}

function KpiCard({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: string;
  hint: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="flex items-center gap-2 text-[11px] tracking-wide text-slate-400 uppercase">
        {icon}
        {label}
      </div>
      <p className="mt-2 font-mono text-2xl font-semibold text-white md:text-3xl">{value}</p>
      <p className="mt-1 text-[11px] text-slate-500">{hint}</p>
    </div>
  );
}
