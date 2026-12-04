"use client";

import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef } from "react";
import type { Dot } from "@/app/live/live-state";

const STYLE = "https://tiles.openfreemap.org/styles/dark";

export function TownMap({
  dots,
  centre,
  focusId,
  fitKey,
  onPick,
}: {
  dots: Dot[];
  centre: [number, number] | null;
  focusId: string | null;
  fitKey: string;
  onPick: (id: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const markers = useRef(new Map<string, { marker: maplibregl.Marker; el: HTMLDivElement }>());
  const fitted = useRef("");
  const pick = useRef(onPick);
  useEffect(() => {
    pick.current = onPick;
  }, [onPick]);

  useEffect(() => {
    if (!box.current) return;
    maplibregl.setWorkerUrl(`https://cdn.jsdelivr.net/npm/maplibre-gl@${maplibregl.getVersion()}/dist/maplibre-gl-worker.mjs`);
    const m = new maplibregl.Map({
      container: box.current,
      style: STYLE,
      center: [25.7294, 66.5039],
      zoom: 12,
      attributionControl: { compact: true },
    });
    map.current = m;
    const all = markers.current;
    // A panel that appears above the map changes its height: tell the map, then fit the town again.
    const watch = new ResizeObserver(() => {
      m.resize();
      fitted.current = "";
    });
    watch.observe(box.current);
    return () => {
      watch.disconnect();
      m.remove();
      map.current = null;
      all.clear();
    };
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const seen = new Set<string>();
    for (const d of dots) {
      seen.add(d.id);
      let entry = markers.current.get(d.id);
      if (!entry) {
        const holder = document.createElement("div");
        const el = document.createElement("div");
        el.className = "live-dot live-dot-new";
        el.title = d.name;
        holder.appendChild(el);
        holder.addEventListener("click", () => pick.current(d.id));
        const marker = new maplibregl.Marker({ element: holder }).setLngLat([d.lng, d.lat]).addTo(m);
        entry = { marker, el };
        markers.current.set(d.id, entry);
      }
      entry.marker.setLngLat([d.lng, d.lat]);
      entry.el.dataset.bookable = String(d.bookable);
      entry.el.dataset.activity = d.activity;
      entry.el.dataset.focus = String(d.id === focusId);
    }
    for (const [id, entry] of markers.current) {
      if (!seen.has(id)) {
        entry.marker.remove();
        markers.current.delete(id);
      }
    }
    if (fitted.current !== fitKey && dots.length) {
      fitted.current = fitKey;
      if (dots.length === 1) m.jumpTo({ center: [dots[0].lng, dots[0].lat], zoom: 13 });
      else {
        const lats = dots.map((d) => d.lat).sort((a, b) => a - b);
        const lngs = dots.map((d) => d.lng).sort((a, b) => a - b);
        const lo = Math.floor(dots.length * 0.05);
        const hi = Math.max(lo, Math.ceil(dots.length * 0.95) - 1);
        m.fitBounds(
          [
            [lngs[lo], lats[lo]],
            [lngs[hi], lats[hi]],
          ],
          { padding: 80, maxZoom: 14, duration: 800 },
        );
      }
    } else if (fitted.current !== fitKey && centre) {
      m.jumpTo({ center: [centre[1], centre[0]], zoom: 12 });
    }
  }, [dots, centre, focusId, fitKey]);

  return (
    <div className="absolute inset-0">
      <div ref={box} className="h-full w-full" />
      <a
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noreferrer"
        className="absolute bottom-11 right-2.5 rounded bg-black/70 px-2 py-1 text-sm text-zinc-200"
      >
        © OpenStreetMap contributors
      </a>
    </div>
  );
}
