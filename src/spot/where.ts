import { CENTRE, bearing, compass, km, plain, round1km, type Pt } from "./geo";
import type { SpotData } from "./data";

// Where the person is. In this order: the place they named (resolved on our own data first), numbers they gave,
// the coarse hint their app passes on, and last the city centre with a question for them. Never stored, never logged.

export type LocationHint = { latitude?: number | string; longitude?: number | string; city?: string; region?: string; country?: string; accuracyKm?: number };

export type Where = {
  lat: number;
  lng: number;
  kind: "named" | "numbers" | "app hint" | "assumed";
  /** What was used, in words. */
  label: string;
  /** How exact, in words. */
  exactness: string;
  /** The finest guess in km of how far off it can be. */
  uncertaintyKm: number;
  source?: string;
  sourceUrl?: string;
  /** When set, the assistant should ask the user this and call again with near. */
  askUser?: string;
  note?: string;
};

const ALIASES: { re: RegExp; label: string; find: (d: SpotData) => (Pt & { sourceUrl: string; approx?: boolean }) | undefined }[] = [
  { re: /\b(railway|train) station\b|\bstation\b|\brautatie/, label: "the railway station", find: (d) => d.starts.find((s) => /railway station/i.test(s.name)) },
  { re: /\bairport\b|\blentoasema|\bRVN\b/i, label: "Rovaniemi Airport", find: (d) => d.starts.find((s) => s.kind === "airport") },
  { re: /santa claus village|santa s village|napapiiri|arctic circle/, label: "Santa Claus Village", find: (d) => d.places.find((p) => p.id === "known-santa-claus-village") && { ...d.places.find((p) => p.id === "known-santa-claus-village")!, sourceUrl: d.places.find((p) => p.id === "known-santa-claus-village")!.sourceUrl } },
  { re: /ounasvaara/, label: "Ounasvaara", find: (d) => d.places.find((p) => p.id === "known-ounasvaara") },
  { re: /\b(city centre|city center|town centre|town center|downtown|centre|center|lordi)/, label: "the city centre", find: (d) => d.starts.find((s) => s.kind === "centre") },
];

const words = (s: string) => plain(s).split(" ").filter((w) => w.length > 2 && !["the", "hotel", "rovaniemi", "and", "lapland"].includes(w));

/** The best match for a name among the hotels, chalets and sights we hold, or null. Every word of the shorter name must be in the longer. */
function matchStart(name: string, d: SpotData) {
  const want = words(name);
  if (want.length === 0) return null;
  let best: { s: SpotData["starts"][number]; score: number } | null = null;
  for (const s of d.starts) {
    const have = words(s.name);
    if (have.length === 0) continue;
    const hit = want.filter((w) => have.some((h) => h === w || (w.length > 4 && h.startsWith(w)))).length;
    if (hit === 0) continue;
    const score = hit / Math.max(want.length, have.length) + (hit === want.length ? 0.5 : 0);
    if (hit === want.length || hit === have.length) if (!best || score > best.score) best = { s, score };
  }
  return best?.s ?? null;
}

const num = (v: unknown) => {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};

export function areaWords(p: Pt, d: SpotData): string {
  const near = d.starts.filter((s) => km(s, p) < 0.8).sort((a, b) => km(a, p) - km(b, p))[0];
  if (near && km(near, p) < 0.5) return `at ${near.name}`;
  const c = km(p, CENTRE);
  if (c < 1.5) return "in the city centre";
  return `${Math.round(c)} km ${compass(bearing(CENTRE, p))} of the city centre`;
}

export function resolveWhere(
  input: { near?: string; lat?: number; lng?: number; locationHint?: LocationHint },
  hint: LocationHint | undefined,
  d: SpotData,
): Where {
  const near = input.near?.trim();
  if (near) {
    const p = plain(near);
    const alias = ALIASES.find((a) => a.re.test(p) || a.re.test(near));
    const a = alias?.find(d);
    if (alias && a)
      return {
        lat: a.lat,
        lng: a.lng,
        kind: "named",
        label: alias.label,
        exactness: `from the place you named, ${alias.label}${a.approx ? " (the position is approximate, within about 1 km)" : ""}`,
        uncertaintyKm: a.approx ? 1 : 0.3,
        sourceUrl: a.sourceUrl,
        source: "OpenStreetMap contributors (ODbL) or the operator's page",
      };
    const s = matchStart(near, d);
    if (s)
      return {
        lat: s.lat,
        lng: s.lng,
        kind: "named",
        label: s.name,
        exactness: `from the place you named, ${s.name}`,
        uncertaintyKm: 0.3,
        source: "OpenStreetMap contributors (ODbL)",
        sourceUrl: s.sourceUrl,
      };
    // The name did not match: fall through to the numbers or the hint, and say so.
    const rest = resolveWhere({ lat: input.lat, lng: input.lng, locationHint: input.locationHint }, hint, d);
    return { ...rest, note: `I could not find "${near.slice(0, 60)}" on our map of Rovaniemi. ${rest.kind === "assumed" ? "" : "Used the position below instead. "}A street address or the name of a hotel, station or sight works best.` };
  }
  const lat = num(input.lat), lng = num(input.lng);
  if (lat !== null && lng !== null) {
    return { lat, lng, kind: "numbers", label: "the position you gave", exactness: "from the coordinates you gave", uncertaintyKm: 0.1 };
  }
  const h = input.locationHint ?? hint;
  const hl = num(h?.latitude), hg = num(h?.longitude);
  if (h && hl !== null && hg !== null) {
    const away = km({ lat: hl, lng: hg }, CENTRE);
    if (away <= 80) {
      const unc = h.accuracyKm ?? 3;
      return {
        lat: hl,
        lng: hg,
        kind: "app hint",
        label: `${areaWords({ lat: hl, lng: hg }, d)}, from your app`,
        exactness: `${areaWords({ lat: hl, lng: hg }, d)}, from your app. An app gives only an approximate place, so it can be a few km off: tell me your hotel or street for a closer answer`,
        uncertaintyKm: unc,
      };
    }
    return {
      ...CENTRE,
      kind: "assumed",
      label: "the city centre (assumed)",
      exactness: "assumed: the city centre. Your app puts you far from Rovaniemi",
      uncertaintyKm: 3,
      askUser: `Your app places you about ${Math.round(away)} km from Rovaniemi${h.city ? ` (${String(h.city).slice(0, 40)})` : ""}. Ask the user where in Rovaniemi they are now (a hotel, a street, the station) and call aurora_spot again with near.`,
    };
  }
  return {
    ...CENTRE,
    kind: "assumed",
    label: "the city centre (assumed)",
    exactness: "assumed: the city centre. No location was given",
    uncertaintyKm: 3,
    askUser: "Ask the user where they are now in Rovaniemi (a hotel name, a street, the station, a village) and call aurora_spot again with near. Until then the answer starts from the city centre.",
  };
}

/** What may be written to a log: nothing finer than 1 km. */
export const loggable = (w: Pick<Where, "lat" | "lng" | "kind">) => ({ kind: w.kind, ...round1km(w) });
