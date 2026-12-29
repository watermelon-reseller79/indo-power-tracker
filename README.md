# Indonesia Power Intelligence

**Indo Power Tracker** — a dark-mode analytics dashboard for the Indonesian power fleet.

![Indonesia Power Intelligence Dashboard](docs/dashboard-preview.png)

**Live Demo:** https://indo-power-tracker.vercel.app/

## Overview

Indonesia Power Intelligence turns two flat CSV exports — existing generators and the RUPTL
national plan — into a single, explorable view of **4,258 power plants** (3,199 existing +
1,059 planned, **190.2 GW** total capacity). A MapLibre GL JS map plots every plant with
valid coordinates, and one shared sidebar — free-text search plus fuel, status and province
filters — drives both tabs: the map and a data quality and CSV export view. Data is read from Supabase
Postgres with a public, read-only key, and a static JSON snapshot keeps the app useful when the
database is slow, paused or unreachable. The stack is Next.js 16 (App Router, Turbopack),
TypeScript, Tailwind v4, MapLibre GL JS, Recharts and Supabase. No API keys are needed for the
basemap or the charts.

## Key features

- **Interactive fleet map** — 4,258 plants as a MapLibre GL JS GeoJSON circle layer on a dark
  basemap (OpenFreeMap, no key). Click a plant for a popup card; colour is fuel, and the legend
  explains it. Existing plants plus 1,059 RUPTL planned projects, 190.2 GW in total.
- **Shared sidebar filtering** — search by name or operator, plus fuel, status and province
  checkboxes. The same filters drive the map, the KPI cards, the charts and the export. The
  sidebar collapses into a drawer on small screens.
- **Recharts breakdowns** — capacity by fuel as a horizontal bar chart, and project count by
  status as a donut. Both follow the same filters as the map.
- **Data quality tab** — lists every row flagged `has_data_issue` (missing coordinates,
  capacity or fuel, or coordinates outside Indonesia), so bad data is visible instead of hidden.
- **CSV export** — exports exactly the filtered rows, with the same columns as the database.

## Architecture & data flow

```
data/raw/existing_generators.csv
data/raw/ruptl_generators.csv
            │
            ▼
scripts/ingest.mjs  (npm run ingest)
  · parse CSV, normalise fuel codes (PLTU→Coal, PLTP→Geothermal, …)
  · standardise status and province names
  · flag has_data_issue (no coords / no capacity / out-of-bounds coords)
  · write public/fallback_plants.json
  · upsert to Supabase in 500-row chunks (secret key, server only)
            │
            ├──────────────────────────────┐
            ▼                              ▼
Supabase Postgres                   public/fallback_plants.json
table power_plants                  (static snapshot, shipped with the app)
RLS on, public SELECT only                    │
            │                                 │
            ▼                                 ▼
        Next.js 16 app  ──  lib/plants.ts  ──┘
        · paginate 1,000 rows per request
        · 6s timeout, then fall back to the JSON snapshot
            │
            ▼
  app/page.tsx → components/dashboard.tsx
    ├── components/filters-sidebar.tsx  (shared filters)
    ├── components/map-panel.tsx        (MapLibre GL JS)
    ├── components/charts-panel.tsx     (Recharts: fuel capacity bar, status donut)
    └── components/data-quality.tsx     (flags + CSV export)
```

The header shows **Live DB** when Supabase answers, and **Offline Backup Mode** when the app had
to use the JSON snapshot. Hover the badge to see the reason.

## Notable engineering decisions

- **Modern Supabase key separation.** The browser uses only
  `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` with Row Level Security (public `SELECT` policy,
  no writes). `SUPABASE_SECRET_KEY` exists only for `scripts/ingest.mjs` in a local
  `.env.local`, and never reaches client code or Vercel.
- **Deterministic pagination past the 1,000-row cap.** Supabase caps API responses at 1,000
  rows, so `lib/plants.ts` pages with `.order("id", { ascending: true }).range(from, to)` and
  stops on a short page. A stable sort means no row is skipped or duplicated between pages.
- **Graceful degradation.** A 6-second abort signal wraps the whole live fetch. On a missing
  env var, timeout, error or an empty result, the app loads `public/fallback_plants.json` and
  shows an explicit **Offline Backup Mode** badge. This matters on free-tier Supabase, where a
  paused database would otherwise mean a blank dashboard.
- **Non-destructive validation.** Bad rows are kept and marked `has_data_issue` instead of
  being dropped, so reviewers can see what is missing. Plants without coordinates are left off
  the map but stay in the tables and in the CSV export.
- **Worker bundling and CSS cascade fixes.** Turbopack does not bundle the MapLibre worker
  correctly, so the worker files are served from `public/maplibre/` via `setWorkerUrl()`
  (re-copy them after a `maplibre-gl` upgrade). `maplibre-gl.css` also outranks Tailwind's
  layered utilities — MapLibre's `.maplibregl-map { position: relative }` beat `.absolute` and
  collapsed the map height. The fix: import `maplibre-gl.css` once in `app/globals.css` before
  the overrides, and scope every dark override with `.indo-map-root`
  (`.indo-map-root .maplibregl-popup-content`, …). Specificity, not load order, now wins.
- **GeoJSON layer, not 4,258 DOM markers.** One circle layer keeps pan and zoom smooth, and
  filters update the source data instead of mounting thousands of elements.

## Local setup

```bash
npm install

# 1. Create the table and the read-only policy
#    Paste schema.sql into the Supabase SQL editor and run it.

# 2. Environment variables (.env.local, never committed)
#    NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
#    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable or anon key>
#    SUPABASE_SECRET_KEY=<secret or service_role key — local ingest only>

# 3. Load the data (writes public/fallback_plants.json and fills Supabase)
npm run ingest

# 4. Run the app
npm run dev     # http://localhost:3000
npm run build   # production build
npm run lint
```

The app still starts without the `NEXT_PUBLIC_*` variables: it reads
`public/fallback_plants.json` and reports **Offline Backup Mode**.

### Deployment (Vercel)

1. Import the repository and let Vercel detect Next.js.
2. Add **only** these two environment variables:
   `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
3. Deploy. Do **not** add `SUPABASE_SECRET_KEY` — ingestion runs locally, and the secret must
   never be exposed to the browser.
4. Add a dashboard screenshot at `docs/dashboard-preview.png`.

## Data attribution

Plant data comes from **Indonesia Power Map** — [indonesiapowermap.com](https://indonesiapowermap.com).
The dashboard footer states this source. Basemap tiles by [OpenFreeMap](https://openfreemap.org).
