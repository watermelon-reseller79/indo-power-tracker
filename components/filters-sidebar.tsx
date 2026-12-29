"use client";

import { Search, SlidersHorizontal, X } from "lucide-react";
import { fuelColor } from "@/lib/constants";

export type FilterState = {
  query: string;
  provinces: string[];
  fuels: string[];
  statuses: string[];
};

export const EMPTY_FILTERS: FilterState = {
  query: "",
  provinces: [],
  fuels: [],
  statuses: [],
};

type Props = {
  filters: FilterState;
  onChange: (next: FilterState) => void;
  onReset: () => void;
  provinces: string[];
  fuels: string[];
  statuses: string[];
  filteredCount: number;
  totalCount: number;
  open: boolean;
  onClose: () => void;
};

function toggle(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

const activeCount = (filters: FilterState): number =>
  filters.provinces.length + filters.fuels.length + filters.statuses.length;

export default function FiltersSidebar({
  filters,
  onChange,
  onReset,
  provinces,
  fuels,
  statuses,
  filteredCount,
  totalCount,
  open,
  onClose,
}: Props) {
  const active = activeCount(filters);

  return (
    <>
      {open && (
        <button
          type="button"
          aria-label="Close filters"
          className="fixed inset-0 z-30 bg-slate-950/70 lg:hidden"
          onClick={onClose}
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-72 overflow-y-auto border-r border-slate-800 bg-slate-950 p-4 transition-transform lg:sticky lg:top-0 lg:z-0 lg:h-screen lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-xs font-semibold tracking-widest text-slate-400 uppercase">
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Filters
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onReset}
              disabled={active === 0 && filters.query === ""}
              className="rounded border border-slate-700 px-2 py-1 text-[11px] text-slate-300 hover:border-slate-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              Reset filters
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded p-1 text-slate-400 hover:text-white lg:hidden"
              aria-label="Close filters"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <label className="mb-1 block text-[11px] tracking-wide text-slate-500 uppercase">
          Search name or operator
        </label>
        <div className="relative mb-1">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-slate-500" />
          <input
            type="search"
            value={filters.query}
            onChange={(event) => onChange({ ...filters, query: event.target.value })}
            placeholder="e.g. PLTU, PLN, Sumba"
            className="w-full rounded-lg border border-slate-700 bg-slate-900 py-2 pr-2 pl-8 text-xs text-slate-200 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
          />
        </div>
        <p className="mb-5 text-[11px] text-slate-500">
          Showing <span className="font-mono text-emerald-400">{filteredCount.toLocaleString()}</span> of{" "}
          {totalCount.toLocaleString()} plants
        </p>

        <FilterGroup
          title="Province"
          items={provinces}
          selected={filters.provinces}
          onToggle={(value) => onChange({ ...filters, provinces: toggle(filters.provinces, value) })}
        />

        <FilterGroup
          title="Fuel type"
          items={fuels}
          selected={filters.fuels}
          onToggle={(value) => onChange({ ...filters, fuels: toggle(filters.fuels, value) })}
          renderDot={(value) => fuelColor(value)}
        />

        <FilterGroup
          title="Status"
          items={statuses}
          selected={filters.statuses}
          onToggle={(value) => onChange({ ...filters, statuses: toggle(filters.statuses, value) })}
        />
      </aside>
    </>
  );
}

function FilterGroup({
  title,
  items,
  selected,
  onToggle,
  renderDot,
}: {
  title: string;
  items: string[];
  selected: string[];
  onToggle: (value: string) => void;
  renderDot?: (value: string) => string;
}) {
  return (
    <fieldset className="mb-5">
      <legend className="mb-1 flex w-full items-center justify-between text-[11px] tracking-wide text-slate-500 uppercase">
        {title}
        {selected.length > 0 && (
          <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-400">
            {selected.length}
          </span>
        )}
      </legend>
      <div className="max-h-40 space-y-0.5 overflow-y-auto rounded-lg border border-slate-800 bg-slate-900/50 p-1.5">
        {items.length === 0 && <p className="px-1 py-1 text-[11px] text-slate-600">No options</p>}
        {items.map((item) => {
          const checked = selected.includes(item);
          return (
            <label
              key={item}
              className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-[11px] text-slate-300 hover:bg-slate-800/70"
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => onToggle(item)}
                className="h-3 w-3 accent-emerald-500"
              />
              {renderDot && (
                <span
                  className="inline-block h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: renderDot(item) }}
                />
              )}
              <span className="truncate">{item}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
