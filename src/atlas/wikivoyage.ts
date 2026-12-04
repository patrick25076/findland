import { readFile } from "node:fs/promises";
import path from "node:path";
import { cached, getText } from "@/atlas/net";
import { outsideText } from "@/safety/untrusted";

// What to see, do and eat in Rovaniemi from the Wikivoyage guide, licence CC BY-SA 4.0.
// The listing parser is adapted from lib/sights.ts of the owner's Atlas project. Here it also keeps the
// hours, the price and the directions as the guide writes them, and for places to eat the guide's own
// price level (Budget, Mid-range, Splurge). A community guide can be out of date: every line says so.

export const WIKIVOYAGE = {
  source: "Wikivoyage, the Rovaniemi guide",
  licence: "CC BY-SA 4.0",
  licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
  sourceUrl: "https://en.wikivoyage.org/wiki/Rovaniemi",
};
const API = "https://en.wikivoyage.org/w/api.php?action=parse&page=Rovaniemi&prop=wikitext&format=json&formatversion=2";

export type Listing = {
  kind: "see" | "do" | "eat" | "drink";
  name: string;
  about: string;
  hours?: string;
  price?: string;
  directions?: string;
  address?: string;
  url?: string;
  lat?: number;
  lng?: number;
  level?: "budget" | "mid-range" | "splurge";
  /** The guide marks the place's web address as dead: it may have closed. */
  deadLink?: boolean;
};

export function clean(wikitext: string): string {
  return wikitext
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2")
    .replace(/\[\[([^\]]+)\]\]/g, "$1")
    .replace(/\[https?:\/\/\S+ ([^\]]+)\]/g, "$1")
    .replace(/\[https?:\/\/\S+\]/g, "")
    .replace(/'''?/g, "")
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, "")
    .replace(/<ref[^/]*\/>/g, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/\{\{[^}]*\}\}/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function levelAt(wikitext: string, index: number): Listing["level"] {
  const before = wikitext.slice(0, index);
  const heads = [...before.matchAll(/\n===+\s*([^=\n]+?)\s*===+/g)];
  const last = heads.at(-1)?.[1].toLowerCase() ?? "";
  if (/budget/.test(last)) return "budget";
  if (/mid/.test(last)) return "mid-range";
  if (/splurge/.test(last)) return "splurge";
  return undefined;
}

export function parseListings(wikitext: string): Listing[] {
  const out: Listing[] = [];
  for (const m of wikitext.matchAll(/\{\{(see|do|eat|drink)\s*\|([\s\S]*?)\}\}(?=\s*(?:\n|\*|$))/gi)) {
    const kind = m[1].toLowerCase() as Listing["kind"];
    const fields: Record<string, string> = {};
    let depth = 0;
    let cur = "";
    const parts: string[] = [];
    // A dead link note sits after the listing on the same line and would be read as part of it.
    const deadLink = /\{\{\s*dead link/i.test(m[0]);
    const body = m[2].replace(/\}\}\s*\{\{\s*dead link[\s\S]*$/i, "").replace(/\{\{\s*dead link[^}]*\}\}/gi, "");
    for (let i = 0; i < body.length; i++) {
      const two = body.slice(i, i + 2);
      if (two === "[[" || two === "{{") depth++;
      if (two === "]]" || two === "}}") depth = Math.max(0, depth - 1);
      if (body[i] === "|" && depth === 0) {
        parts.push(cur);
        cur = "";
      } else cur += body[i];
    }
    parts.push(cur);
    for (const part of parts) {
      const eq = part.indexOf("=");
      if (eq > 0) fields[part.slice(0, eq).trim().toLowerCase()] = part.slice(eq + 1).trim();
    }
    const name = clean(fields.name ?? "");
    if (!name) continue;
    const text = (k: string, max: number) => clean(fields[k] ?? "").slice(0, max) || undefined;
    const lat = Number(fields.lat);
    const lng = Number(fields.long);
    const url = fields.url?.trim();
    out.push({
      kind,
      name,
      about: clean(fields.content ?? "").slice(0, 260),
      hours: text("hours", 140),
      price: text("price", 140),
      directions: text("directions", 140),
      address: text("address", 100),
      url: url && /^https?:\/\//.test(url) ? url : undefined,
      lat: fields.lat && Number.isFinite(lat) ? lat : undefined,
      lng: fields.long && Number.isFinite(lng) ? lng : undefined,
      level: kind === "eat" ? levelAt(wikitext, m.index ?? 0) : undefined,
      deadLink: deadLink || undefined,
    });
  }
  return out;
}

type Kept = { readAt: string; listings: Listing[] };

// Anyone can edit the guide, so its words are cleaned as outside text before they go into an answer:
// no hidden characters, no sentences aimed at an assistant, no links.
const tidy = (text: string | undefined, max: number) => (text ? outsideText(text, { max }).text || undefined : undefined);
const cleaned = (l: Listing): Listing => ({
  ...l,
  name: tidy(l.name, 80) ?? "",
  about: tidy(l.about, 260) ?? "",
  hours: tidy(l.hours, 140),
  price: tidy(l.price, 140),
  directions: tidy(l.directions, 140),
  address: tidy(l.address, 100),
});
const safe = (listings: Listing[]) => listings.map(cleaned).filter((l) => l.name);

/** The guide's listings: read live once a day, else the copy kept in data/atlas on 4 December 2026. */
export async function rovaniemiGuide(): Promise<{ listings: Listing[]; readAt: string; live: boolean }> {
  const live = await cached("wikivoyage:rovaniemi", 86_400, async () => {
    const body = JSON.parse(await getText("wikivoyage", "guide Rovaniemi", API, { ms: 6000 })) as { parse?: { wikitext?: string } };
    const listings = parseListings(body.parse?.wikitext ?? "");
    if (listings.length < 20) throw new Error("too few listings in the guide");
    return listings;
  });
  if (live) return { listings: safe(live.value), readAt: live.readAt, live: true };
  const kept = JSON.parse(await readFile(path.join(process.cwd(), "data", "atlas", "rovaniemi.wikivoyage.json"), "utf8")) as Kept;
  return { listings: safe(kept.listings), readAt: kept.readAt, live: false };
}
