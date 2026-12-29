"use client";

import { useEffect, useRef, useState } from "react";
// maplibre-gl v6 has no default export; use named imports.
import {
  Map as MapLibreMap,
  NavigationControl,
  Popup,
  setWorkerUrl,
  type GeoJSONSource,
} from "maplibre-gl";
import type { FeatureCollection, Point } from "geojson";
// maplibre-gl.css is imported once in app/globals.css so our dark overrides
// always come after it in the same stylesheet.
import type { PowerPlant } from "@/lib/plants";
import { FUEL_ORDER, fuelColor, hasValidCoords } from "@/lib/constants";

// Basemap: OpenFreeMap dark vector style, no API key needed.
// Optional alternative (needs a free CARTO key):
// https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json?key=YOUR_KEY
const BASEMAP_STYLE_URL = "https://tiles.openfreemap.org/styles/dark";

// Turbopack does not bundle the MapLibre worker correctly in Next 16, so the
// worker files are served from /public/maplibre/. These are copies of
// node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs and maplibre-gl-shared.mjs.
// Re-copy them from node_modules after a maplibre-gl upgrade.
let workerUrlSet = false;
function ensureWorkerUrl() {
  if (workerUrlSet) return;
  setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");
  workerUrlSet = true;
}

const SOURCE_ID = "plants";
const LAYER_ID = "plants-circles";

const escapeHtml = (value: unknown): string =>
  String(value ?? "—").replace(/[&<>"']/g, (char) => {
    switch (char) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      default:
        return "&#39;";
    }
  });

const toGeoJson = (plants: PowerPlant[]): FeatureCollection<Point> => ({
  type: "FeatureCollection",
  features: plants
    .filter((plant) => hasValidCoords(plant.latitude, plant.longitude))
    .map((plant) => ({
      type: "Feature",
      geometry: {
        type: "Point",
        coordinates: [plant.longitude as number, plant.latitude as number],
      },
      properties: {
        id: plant.id,
        name: plant.name,
        operator: plant.operator,
        province: plant.province,
        fuel_type: plant.fuel_type,
        status: plant.status,
        capacity_mw: plant.capacity_mw,
        color: fuelColor(plant.fuel_type),
      },
    })),
});

const STATUS_COLORS: Record<string, string> = {
  Operating: "#34d399",
  Construction: "#fbbf24",
  Committed: "#a78bfa",
  Planned: "#38bdf8",
  Proposed: "#94a3b8",
  Study: "#94a3b8",
};

const statusColor = (status: string | null): string =>
  (status && STATUS_COLORS[status]) || "#94a3b8";

const popupHtml = (feature: {
  properties: Record<string, unknown> | null;
}): string => {
  const p = feature.properties ?? {};
  const fuel = p.fuel_type == null ? null : String(p.fuel_type);
  const status = p.status == null ? null : String(p.status);
  const dotColor = typeof p.color === "string" ? p.color : "#94a3b8";
  const tone = statusColor(status);

  const rows: [string, unknown][] = [
    ["Operator", p.operator == null || p.operator === "" ? "—" : p.operator],
    ["Province", p.province],
    ["Fuel", fuel],
    ["Status", status],
  ];
  const capacity =
    p.capacity_mw == null
      ? "Not reported"
      : `${Number(p.capacity_mw).toLocaleString("en-US")} MW`;

  return `<div class="plant-popup">
    <div class="plant-popup-header">
      <p class="plant-popup-name">${escapeHtml(p.name ?? "Unknown plant")}</p>
      <div class="plant-popup-meta">
        <span class="plant-popup-dot" style="background:${dotColor}"></span>
        <span class="plant-popup-fuel">${escapeHtml(fuel ?? "Unknown fuel")}</span>
        <span class="plant-popup-status" style="color:${tone};border-color:${tone};background:${tone}1f">${escapeHtml(status ?? "Unknown")}</span>
      </div>
    </div>
    <dl class="plant-popup-list">
      ${rows
        .map(
          ([label, value]) =>
            `<div class="plant-popup-row"><dt>${label}</dt><dd>${escapeHtml(value ?? "—")}</dd></div>`,
        )
        .join("")}
      <div class="plant-popup-row"><dt>Capacity</dt><dd class="plant-popup-num">${escapeHtml(capacity)}</dd></div>
    </dl>
  </div>`;
};

type PopupRef = { current: Popup | null };
type IdRef = { current: number | null };
type ClickPoint = { lng: number; lat: number };

const featureCoords = (
  feature: { properties: Record<string, unknown> | null },
  fallback: ClickPoint | undefined,
): [number, number] | undefined => {
  const coords = (feature as { geometry?: { coordinates?: [number, number] } }).geometry
    ?.coordinates;
  if (coords) return coords;
  return fallback ? [fallback.lng, fallback.lat] : undefined;
};

// Opens one popup at a time and remembers which plant it belongs to.
function openPlantPopup(
  map: MapLibreMap,
  feature: { properties: Record<string, unknown> | null },
  clickPoint: ClickPoint | undefined,
  popupRef: PopupRef,
  activeIdRef: IdRef,
) {
  const coordinates = featureCoords(feature, clickPoint);
  if (!coordinates) return;

  popupRef.current?.remove();

  const popup = new Popup({ closeButton: true, maxWidth: "280px", offset: 12 })
    .setLngLat(coordinates)
    .setHTML(popupHtml(feature))
    .addTo(map);

  popupRef.current = popup;
  const rawId = feature.properties?.id;
  activeIdRef.current = typeof rawId === "number" ? rawId : Number(rawId);
}


// Ids of the interaction listeners already bound to a map instance. Strict Mode
// mounts the effect twice, so this keeps the listeners from stacking up.
const boundInteraction = new WeakSet<MapLibreMap>();

type SelectHandler = (
  feature: { properties: Record<string, unknown> | null },
  clickPoint: ClickPoint,
) => void;

function bindPlantInteraction(map: MapLibreMap, onSelect: SelectHandler) {
  if (boundInteraction.has(map)) return;
  boundInteraction.add(map);

  map.on("click", LAYER_ID, (event) => {
    const feature = event.features?.[0];
    if (!feature) return;
    onSelect(feature as { properties: Record<string, unknown> | null }, event.lngLat);
  });

  map.on("mouseenter", LAYER_ID, () => {
    map.getCanvas().style.cursor = "pointer";
  });
  map.on("mouseleave", LAYER_ID, () => {
    map.getCanvas().style.cursor = "";
  });
}

// Adds the source and layer on the first call, then only pushes new data.
// Safe to call whether or not the style "load" event already fired.
function syncPlants(map: MapLibreMap, plants: PowerPlant[], onSelect: SelectHandler) {
  const data = toGeoJson(plants);
  const source = map.getSource(SOURCE_ID) as GeoJSONSource | undefined;

  if (source) {
    source.setData(data);
    return;
  }
  if (!map.isStyleLoaded()) return;

  map.addSource(SOURCE_ID, { type: "geojson", data });
  map.addLayer({
    id: LAYER_ID,
    type: "circle",
    source: SOURCE_ID,
    paint: {
      "circle-color": ["get", "color"],
      "circle-radius": [
        "interpolate",
        ["linear"],
        ["coalesce", ["get", "capacity_mw"], 0],
        0,
        2.5,
        100,
        4,
        1000,
        7,
        5000,
        16,
      ],
      "circle-opacity": 0.8,
      "circle-stroke-color": "#0b1220",
      "circle-stroke-width": 0.6,
    },
  });

  bindPlantInteraction(map, onSelect);
}

// Cosmetic style warnings that must not raise the error banner.
const IGNORED_ERROR_PATTERNS = [
  "circle-11",
  "styleimagemissing",
  "AbortError",
  "signal is aborted",
  "Failed to fetch",
];

export default function MapPanel({ plants }: { plants: PowerPlant[] }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const plantsRef = useRef(plants);
  const popupRef = useRef<Popup | null>(null);
  const activePopupIdRef = useRef<number | null>(null);

  useEffect(() => {
    plantsRef.current = plants;
  }, [plants]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;

    ensureWorkerUrl();

    let disposed = false;
    let map: MapLibreMap;

    try {
      map = new MapLibreMap({
        container,
        style: BASEMAP_STYLE_URL,
        center: [118.0, -2.5],
        zoom: 4.3,
        attributionControl: { compact: true },
      });
    } catch (initError) {
      const message =
        initError instanceof Error
          ? `Map failed to start: ${initError.message}`
          : "Map failed to start.";
      console.error(message);
      // Report outside the effect body: the lint rule forbids a synchronous setState here.
      setTimeout(() => setError(message), 0);
      return;
    }

    mapRef.current = map;
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");

    // The dark basemap asks for a sprite image that OpenFreeMap does not ship.
    // Answer with a 1x1 transparent pixel so the console stays quiet.
    map.on("styleimagemissing", (event) => {
      const id = event.id;
      if (!id || map.hasImage(id)) return;
      try {
        map.addImage(id, new ImageData(1, 1), { pixelRatio: 1 });
      } catch {
        // Ignore: a duplicate or unusable image id is not worth an error.
      }
    });

    map.on("error", (event) => {
      const message =
        (event.error as Error | undefined)?.message ?? "Unknown map error.";
      if (IGNORED_ERROR_PATTERNS.some((pattern) => message.includes(pattern))) return;
      console.error("MapLibre error:", message);
      if (!disposed) setError(message);
    });

    const canvas = map.getCanvas();
    const handleContextLost = (event: Event) => {
      event.preventDefault();
      if (!disposed) setError("WebGL context lost. Reload the page to restore the map.");
    };
    canvas.addEventListener("webglcontextlost", handleContextLost);

    // MapLibre measures the container on creation. The panel is sized by CSS, so
    // measure again after layout and whenever the box changes.
    const resize = () => {
      if (disposed) return;
      map.resize();
    };
    const frame = requestAnimationFrame(resize);
    const observer = new ResizeObserver(resize);
    observer.observe(container);

    map.once("load", () => {
      if (disposed) return;
      syncPlants(map, plantsRef.current, (feature, clickPoint) =>
        openPlantPopup(map, feature, clickPoint, popupRef, activePopupIdRef),
      );
      map.resize();
      setReady(true);
    });

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.removeEventListener("webglcontextlost", handleContextLost);
      popupRef.current = null;
      activePopupIdRef.current = null;
      mapRef.current = null;
      map.remove();
      setReady(false);
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;

    syncPlants(map, plants, (feature, clickPoint) =>
      openPlantPopup(map, feature, clickPoint, popupRef, activePopupIdRef),
    );

    // A popup for a plant that the filters now exclude must not stay on screen.
    const activeId = activePopupIdRef.current;
    if (
      activeId !== null &&
      popupRef.current &&
      !plants.some((plant) => plant.id === activeId)
    ) {
      popupRef.current.remove();
      popupRef.current = null;
      activePopupIdRef.current = null;
    }
  }, [plants, ready]);

  return (
    <div className="indo-map-root relative h-[420px] w-full overflow-hidden rounded-xl border border-slate-800 bg-slate-900 md:h-[520px]">
      {/* MapLibre puts `maplibregl-map` on its own target div, and that class
          sets `position: relative`. Keep it off the absolute wrapper so the
          map keeps a real height. */}
      {/* No z-index here: the popup uses z-index 20 and must sit above the
          legend (z-10) in the same stacking order as its siblings. */}
      <div className="absolute inset-0">
        <div ref={containerRef} className="h-full w-full" />
      </div>

      <div className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-lg border border-slate-700/80 bg-slate-950/85 px-3 py-2 backdrop-blur">
        <p className="mb-1.5 text-[10px] font-semibold tracking-widest text-slate-400 uppercase">
          Fuel type
        </p>
        <ul className="grid grid-cols-3 gap-x-3 gap-y-1">
          {FUEL_ORDER.map((fuel) => (
            <li key={fuel} className="flex items-center gap-1.5 text-[11px] text-slate-300">
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: fuelColor(fuel) }}
              />
              {fuel}
            </li>
          ))}
        </ul>
      </div>

      <div className="pointer-events-none absolute top-3 left-3 z-10 rounded border border-slate-700/70 bg-slate-950/80 px-2 py-1 text-[10px] tracking-wide text-slate-400 uppercase">
        Circle size = capacity (MW)
      </div>

      {error && (
        <div
          role="alert"
          className="absolute inset-x-3 top-3 z-20 rounded-lg border border-red-500/40 bg-red-950/90 px-3 py-2 text-[11px] text-red-200"
        >
          <span className="font-semibold">Map error:</span> {error}
        </div>
      )}
    </div>
  );
}
