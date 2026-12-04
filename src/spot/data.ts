import { readFile } from "node:fs/promises";
import path from "node:path";

// The precomputed file from scripts/spot/build.mjs: night light grid, candidate places with their darkness and
// the view to the north, and places a traveller can start from. Read once, kept in memory.

export type Sourced = { source: string; sourceUrl: string; readAt: string };
export type Place = {
  id: string;
  name: string;
  kind: string;
  lat: number;
  lng: number;
  kmFromCentre: number;
  lightHere: number;
  lightAround3km: number;
  lightNorth: number;
  view: { elevationM: number; meanDeg: number; maxDeg: number } | null;
} & Sourced;
export type Start = { id?: string; name: string; lat: number; lng: number; kind: string; sourceUrl: string; approx?: boolean };
export type SpotData = {
  builtAt: string;
  centre: { lat: number; lng: number };
  sources: {
    darkness: { source: string; sourceUrl: string; licence: string; what: string };
    terrain: { source: string; sourceUrl: string; licence: string; what: string };
    places: { source: string; sourceUrl: string; licence: string }[];
  };
  grid: { cellKm: number; cells: number; halfWidthKm: number; rowOrder: string; scale: string; rows: string[] };
  starts: Start[];
  places: Place[];
};

let kept: Promise<SpotData> | null = null;
export const spotData = () =>
  (kept ??= readFile(path.join(process.cwd(), "data", "spot", "rovaniemi.spot.json"), "utf8").then((t) => JSON.parse(t) as SpotData));
