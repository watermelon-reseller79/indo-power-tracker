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
import "maplibre-gl/dist/maplibre-gl.css";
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

const popupHtml = (feature: {
  properties: Record<string, unknown> | null;
}): string => {
  const p = feature.properties ?? {};
  const rows: [string, unknown][] = [
    ["Operator", p.operator],
    ["Province", p.province],
    ["Fuel", p.fuel_type],
    ["Status", p.status],
  ];
  const capacity = p.capacity_mw == null ? "Not reported" : `${p.capacity_mw} MW`;
  return `<div class="plant-popup">
    <p class="plant-popup-title">${escapeHtml(p.name)}</p>
    <dl class="plant-popup-list">
      ${rows
        .map(
          ([label, value]) =>
            `<div><dt>${label}</dt><dd>${escapeHtml(value ?? "—")}</dd></div>`,
        )
        .join("")}
      <div><dt>Capacity</dt><dd>${escapeHtml(capacity)}</dd></div>
    </dl>
  </div>`;
};

export default function MapPanel({ plants }: { plants: PowerPlant[] }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const [ready, setReady] = useState(false);
  const plantsRef = useRef(plants);

  useEffect(() => {
    plantsRef.current = plants;
  }, [plants]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    ensureWorkerUrl();

    const map = new MapLibreMap({
      container: containerRef.current,
      style: BASEMAP_STYLE_URL,
      center: [118.0, -2.5],
      zoom: 4.3,
      attributionControl: { compact: true },
    });
    mapRef.current = map;
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");

    map.on("load", () => {
      map.addSource("plants", {
        type: "geojson",
        data: toGeoJson(plantsRef.current),
      });

      map.addLayer({
        id: "plants-circles",
        type: "circle",
        source: "plants",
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

      map.on("click", "plants-circles", (event) => {
        const feature = event.features?.[0];
        if (!feature) return;
        new Popup({ closeButton: true, maxWidth: "280px" })
          .setLngLat(event.lngLat)
          .setHTML(popupHtml(feature as { properties: Record<string, unknown> | null }))
          .addTo(map);
      });

      map.on("mouseenter", "plants-circles", () => {
        map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", "plants-circles", () => {
        map.getCanvas().style.cursor = "";
      });

      setReady(true);
    });

    return () => {
      map.remove();
      mapRef.current = null;
      setReady(false);
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const source = map.getSource("plants") as GeoJSONSource | undefined;
    source?.setData(toGeoJson(plants));
  }, [plants, ready]);

  return (
    <div className="relative h-[420px] w-full overflow-hidden rounded-xl border border-slate-800 md:h-[520px]">
      <div ref={containerRef} className="absolute inset-0" />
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
    </div>
  );
}
