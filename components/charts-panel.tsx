"use client";

import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Pie,
  PieChart,
  Rectangle,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { PowerPlant } from "@/lib/plants";
import { STATUS_ORDER, fuelColor } from "@/lib/constants";

type BarRectProps = {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  payload?: { fill?: string };
};

// Recharts v3 removed the <Cell> pattern for bars; colour each bar from its datum.
const renderBar = (props: BarRectProps) => {
  const { x = 0, y = 0, width = 0, height = 0, payload } = props;
  return (
    <Rectangle
      x={x}
      y={y}
      width={width}
      height={height}
      fill={payload?.fill ?? "#64748b"}
      radius={[0, 4, 4, 0]}
    />
  );
};

const STATUS_COLORS: Record<string, string> = {
  Operating: "#34d399",
  Construction: "#fbbf24",
  Committed: "#60a5fa",
  Planned: "#a78bfa",
  Proposed: "#f472b6",
  Study: "#94a3b8",
};

const tooltipStyle = {
  backgroundColor: "#0f172a",
  border: "1px solid #334155",
  borderRadius: 8,
  fontSize: 12,
  color: "#e2e8f0",
};

export default function ChartsPanel({ plants }: { plants: PowerPlant[] }) {
  const fuelData = useMemo(() => {
    const totals = new Map<string, number>();
    for (const plant of plants) {
      const fuel = plant.fuel_type ?? "Other";
      totals.set(fuel, (totals.get(fuel) ?? 0) + (plant.capacity_mw ?? 0));
    }
    return [...totals.entries()]
      .map(([fuel, mw]) => ({
        fuel,
        mw: Math.round(mw * 10) / 10,
        fill: fuelColor(fuel),
      }))
      .sort((a, b) => b.mw - a.mw);
  }, [plants]);

  const statusData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const plant of plants) {
      const status = plant.status ?? "Unknown";
      counts.set(status, (counts.get(status) ?? 0) + 1);
    }
    const rank = (status: string) => {
      const index = STATUS_ORDER.indexOf(status);
      return index === -1 ? STATUS_ORDER.length : index;
    };
    return [...counts.entries()]
      .map(([status, value]) => ({
        status,
        value,
        fill: STATUS_COLORS[status] ?? "#64748b",
      }))
      .sort((a, b) => rank(a.status) - rank(b.status));
  }, [plants]);

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
        <h3 className="text-sm font-semibold text-slate-200">Total Capacity (MW) by Fuel Type</h3>
        <p className="mb-3 text-xs text-slate-500">Sum of reported capacity in the current filter</p>
        <div className="h-[300px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={fuelData} layout="vertical" margin={{ top: 4, right: 24, bottom: 4, left: 8 }}>
              <CartesianGrid stroke="#1e293b" horizontal={false} />
              <XAxis
                type="number"
                stroke="#64748b"
                tick={{ fontSize: 11 }}
                tickFormatter={(value: number) => (value >= 1000 ? `${Math.round(value / 1000)}k` : `${value}`)}
              />
              <YAxis
                type="category"
                dataKey="fuel"
                width={82}
                stroke="#94a3b8"
                tick={{ fontSize: 11 }}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(value) => [`${Number(value).toLocaleString()} MW`, "Capacity"]}
                cursor={{ fill: "rgba(148,163,184,0.08)" }}
              />
              <Bar dataKey="mw" shape={renderBar} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
        <h3 className="text-sm font-semibold text-slate-200">Project Count by Status</h3>
        <p className="mb-3 text-xs text-slate-500">Number of plants per build status</p>
        <div className="flex h-[300px] w-full flex-col items-center gap-2 sm:flex-row">
          <div className="h-[210px] w-full sm:h-full sm:w-1/2">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Tooltip contentStyle={tooltipStyle} formatter={(value) => [`${Number(value)} plants`, "Count"]} />
                <Pie
                  data={statusData}
                  dataKey="value"
                  nameKey="status"
                  innerRadius="55%"
                  outerRadius="82%"
                  paddingAngle={2}
                  stroke="#0f172a"
                  strokeWidth={1}
                  isAnimationActive={false}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul className="w-full space-y-1 sm:w-1/2">
            {statusData.map((entry) => (
              <li key={entry.status} className="flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-2 text-slate-300">
                  <span
                    className="inline-block h-2 w-2 rounded-sm"
                    style={{ backgroundColor: entry.fill }}
                  />
                  {entry.status}
                </span>
                <span className="font-mono text-slate-400">{entry.value.toLocaleString()}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
