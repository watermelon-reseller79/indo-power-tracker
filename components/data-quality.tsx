"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  MapPinOff,
  ShieldCheck,
  Zap,
} from "lucide-react";
import type { PowerPlant } from "@/lib/plants";
import { formatNumber, hasValidCoords } from "@/lib/constants";

const PAGE_SIZE = 25;

const coordsProblem = (plant: PowerPlant): boolean =>
  !hasValidCoords(plant.latitude, plant.longitude);

const capacityProblem = (plant: PowerPlant): boolean => plant.capacity_mw == null;

const issueReasons = (plant: PowerPlant): string[] => {
  const reasons: string[] = [];
  if (plant.latitude == null || plant.longitude == null) {
    reasons.push("Missing coordinates");
  } else if (coordsProblem(plant)) {
    reasons.push(
      `Coordinates outside Indonesia box (lat ${plant.latitude}, lon ${plant.longitude})`,
    );
  }
  if (capacityProblem(plant)) reasons.push("Missing or invalid capacity");
  return reasons;
};

const CSV_COLUMNS: (keyof PowerPlant)[] = [
  "id",
  "name",
  "province",
  "fuel_type",
  "capacity_mw",
  "status",
  "latitude",
  "longitude",
  "operator",
  "has_data_issue",
];

const csvCell = (value: unknown): string => {
  if (value == null) return "";
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

const toCsv = (rows: PowerPlant[]): string =>
  [
    CSV_COLUMNS.join(","),
    ...rows.map((row) => CSV_COLUMNS.map((column) => csvCell(row[column])).join(",")),
  ].join("\r\n");

function downloadCsv(rows: PowerPlant[]) {
  const blob = new Blob(["\uFEFF" + toCsv(rows)], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `power-plants-filtered-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function ValidationCard({
  label,
  value,
  tone,
  icon,
}: {
  label: string;
  value: string;
  tone: "ok" | "warn" | "neutral";
  icon: React.ReactNode;
}) {
  const toneClass =
    tone === "warn"
      ? "border-amber-500/30 bg-amber-500/5 text-amber-400"
      : tone === "ok"
        ? "border-emerald-500/25 bg-emerald-500/5 text-emerald-400"
        : "border-slate-800 bg-slate-900/60 text-slate-300";
  return (
    <div className={`rounded-xl border p-4 ${toneClass}`}>
      <div className="flex items-center gap-2 text-[11px] tracking-wide text-slate-400 uppercase">
        {icon}
        {label}
      </div>
      <p className="mt-2 font-mono text-2xl font-semibold">{value}</p>
    </div>
  );
}

export default function DataQuality({ plants }: { plants: PowerPlant[] }) {
  const [page, setPage] = useState(0);

  const flagged = useMemo(() => plants.filter((plant) => plant.has_data_issue), [plants]);
  const coordIssues = useMemo(() => plants.filter(coordsProblem).length, [plants]);
  const capacityIssues = useMemo(() => plants.filter(capacityProblem).length, [plants]);

  const pageCount = Math.max(1, Math.ceil(plants.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageRows = plants.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  return (
    <div className="space-y-5">
      <section>
        <h2 className="mb-2 text-sm font-semibold text-slate-200">Validation Summary</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <ValidationCard
            label="Records Checked"
            value={formatNumber(plants.length)}
            tone="neutral"
            icon={<ShieldCheck className="h-3.5 w-3.5" />}
          />
          <ValidationCard
            label="Flagged Issues"
            value={formatNumber(flagged.length)}
            tone={flagged.length > 0 ? "warn" : "ok"}
            icon={<AlertTriangle className="h-3.5 w-3.5" />}
          />
          <ValidationCard
            label="Missing / Out-of-Bounds Coords"
            value={formatNumber(coordIssues)}
            tone={coordIssues > 0 ? "warn" : "ok"}
            icon={<MapPinOff className="h-3.5 w-3.5" />}
          />
          <ValidationCard
            label="Missing Capacity"
            value={formatNumber(capacityIssues)}
            tone={capacityIssues > 0 ? "warn" : "ok"}
            icon={<Zap className="h-3.5 w-3.5" />}
          />
        </div>
      </section>

      <section className="rounded-xl border border-slate-800 bg-slate-900/60">
        <header className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-200">Flagged Issues</h2>
          <span className="font-mono text-xs text-slate-500">{flagged.length} rows</span>
        </header>
        {flagged.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
            <span className="flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
              All filtered records passed automated coordinate and capacity validation
            </span>
            <p className="text-xs text-slate-500">
              Rows with missing capacity or coordinates outside lat −11.5..6.5 / lon 94.5..141.5
              would appear here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/60 text-[10px] tracking-wider text-slate-500 uppercase">
                <tr>
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Province</th>
                  <th className="px-3 py-2">Fuel</th>
                  <th className="px-3 py-2">Capacity</th>
                  <th className="px-3 py-2">Why flagged</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {flagged.map((plant) => (
                  <tr key={plant.id} className="hover:bg-slate-800/40">
                    <td className="px-3 py-2 text-slate-200">{plant.name}</td>
                    <td className="px-3 py-2 text-slate-400">{plant.province ?? "—"}</td>
                    <td className="px-3 py-2 text-slate-400">{plant.fuel_type ?? "—"}</td>
                    <td className="px-3 py-2 font-mono text-slate-400">
                      {plant.capacity_mw == null ? "—" : `${plant.capacity_mw} MW`}
                    </td>
                    <td className="px-3 py-2 text-amber-400">{issueReasons(plant).join("; ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-slate-800 bg-slate-900/60">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-200">Filtered Data</h2>
            <p className="text-xs text-slate-500">
              {formatNumber(plants.length)} rows · 25 per page
            </p>
          </div>
          <button
            type="button"
            onClick={() => downloadCsv(plants)}
            disabled={plants.length === 0}
            className="flex items-center gap-2 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            Download Filtered Data as CSV
          </button>
        </header>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="bg-slate-950/60 text-[10px] tracking-wider text-slate-500 uppercase">
              <tr>
                <th className="px-3 py-2">ID</th>
                <th className="px-3 py-2">Name</th>
                <th className="px-3 py-2">Province</th>
                <th className="px-3 py-2">Fuel</th>
                <th className="px-3 py-2 text-right">Capacity</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Operator</th>
                <th className="px-3 py-2 text-center">Issue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {pageRows.map((plant) => (
                <tr key={plant.id} className="hover:bg-slate-800/40">
                  <td className="px-3 py-2 font-mono text-slate-500">{plant.id}</td>
                  <td className="max-w-[240px] truncate px-3 py-2 text-slate-200" title={plant.name}>
                    {plant.name}
                  </td>
                  <td className="px-3 py-2 text-slate-400">{plant.province ?? "—"}</td>
                  <td className="px-3 py-2 text-slate-400">{plant.fuel_type ?? "—"}</td>
                  <td className="px-3 py-2 text-right font-mono text-slate-400">
                    {plant.capacity_mw == null ? "—" : plant.capacity_mw.toLocaleString()}
                  </td>
                  <td className="px-3 py-2 text-slate-400">{plant.status ?? "—"}</td>
                  <td className="max-w-[200px] truncate px-3 py-2 text-slate-400" title={plant.operator ?? ""}>
                    {plant.operator ?? "—"}
                  </td>
                  <td className="px-3 py-2 text-center">
                    {plant.has_data_issue ? (
                      <AlertTriangle className="mx-auto h-3.5 w-3.5 text-amber-400" />
                    ) : (
                      <CheckCircle2 className="mx-auto h-3.5 w-3.5 text-slate-600" />
                    )}
                  </td>
                </tr>
              ))}
              {pageRows.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-3 py-8 text-center text-slate-500">
                    No plants match the current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <footer className="flex items-center justify-between border-t border-slate-800 px-4 py-2.5">
          <span className="text-xs text-slate-500">
            Page {safePage + 1} of {pageCount}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setPage((current) => Math.max(0, current - 1))}
              disabled={safePage === 0}
              className="flex items-center gap-1 rounded border border-slate-700 px-2 py-1 text-xs text-slate-300 hover:border-slate-500 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </button>
            <button
              type="button"
              onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))}
              disabled={safePage >= pageCount - 1}
              className="flex items-center gap-1 rounded border border-slate-700 px-2 py-1 text-xs text-slate-300 hover:border-slate-500 disabled:opacity-40"
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}
