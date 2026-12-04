import { placeHours, spansText, type DayHours } from "@/atlas/hours";
import { addDays, weekdayOf } from "@/atlas/net";
import { travelEstimate } from "@/atlas/plan";
import holidaysFi from "../../data/atlas/holidays-fi.json";
import wikivoyage from "../../data/atlas/rovaniemi.wikivoyage.json";
import { km } from "@/aurora/sources";
import merged from "../../data/towns/rovaniemi.merged.json";
import { CLOSE_NOTE, MARGIN, groupsOfBy, hash } from "@/recommend/rotate";
import { travellersSay } from "@/recommend/travellers-say";
import { avoids, partySize, youngest, type Traveller } from "@/recommend/traveller";
import { tagsFor } from "@/tags/filter";
import type { Tags } from "@/tags/tags";

// EATING. The same rules as for tours, for places to eat: hard filters from stated facts only, a quality score
// from evidence we hold, fit to what the traveller said, why lines with a source and a read time, a trade off
// against the next pick. Read from: our menu and hours facts per business (merged file), kn1's tags, the Wikivoyage
// eat listings (CC BY-SA 4.0, kept with their licence line) and what travellers say (intel1). No model writes it.
// Nothing that reaches Findland as money is read anywhere in this file.

type Listing = { kind: string; name: string; about: string; hours?: string; price?: string; directions?: string; address?: string; url?: string; lat?: number; lng?: number; level?: "budget" | "mid-range" | "splurge"; deadLink?: boolean };
const WV = wikivoyage as unknown as { source: string; licence: string; licenceUrl: string; sourceUrl: string; readAt: string; listings: Listing[] };
export const WIKIVOYAGE_LINE = `Some facts here are from ${WV.source} (${WV.sourceUrl}), licence ${WV.licence} (${WV.licenceUrl}). A community guide can be out of date.`;

type Door = { id: string; name: string; website?: string; kind?: string; lat?: number; lng?: number; hours?: string; offers?: { name: string; price?: string }[]; facts?: { about: string; value: string; sourceUrl: string; readAt: string }[] };

export type Ask = {
  meal: "dinner" | "lunch" | "cafe" | "any";
  local: boolean;
  reindeer: boolean;
  salmon: boolean;
  diet?: "vegan" | "vegetarian";
  cheap: boolean;
  special: boolean;
  late: boolean;
  near: { name: string; lat: number; lng: number; named: boolean };
  date?: string;
  people?: number;
  childAge?: number;
};

export const EAT_WORDS = /\b(dinner|lunch|supper|restaurants?|caf[eé]s?|coffee|eat|eating|food|meals?|dine|dining|brunch|breakfast|bistro|ravintola|hungry|vegan|vegetarian|pastry|cake)\b/i;
export const wantsToEat = (need: string) => EAT_WORDS.test(need);

const PLACES: { re: RegExp; name: string; lat: number; lng: number }[] = [
  { re: /santa claus village|santa village|napapiiri|arctic circle/i, name: "Santa Claus Village", lat: 66.5436, lng: 25.8473 },
  { re: /station|railway|train/i, name: "the railway station", lat: 66.4983, lng: 25.7045 },
  { re: /arktikum/i, name: "Arktikum", lat: 66.5076, lng: 25.7255 },
  { re: /airport/i, name: "the airport", lat: 66.5648, lng: 25.8304 },
];
const CENTRE = { name: "the centre", lat: 66.5025537, lng: 25.7303912 };
const NUMBER_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

/** Finnish public holidays and the eves people go out on, by date. Weekly opening hours do not cover them. */
const HOLIDAYS = new Map<string, string>([
  ...(holidaysFi as { holidays: { date: string; name: string }[] }).holidays.map((h) => [h.date, h.name] as [string, string]),
  ...["2026", "2027"].flatMap((y) => [[`${y}-12-24`, "Christmas Eve"], [`${y}-12-31`, "New Year's Eve"]] as [string, string][]),
]);

export function readAsk(need: string, t: Traveller | undefined, today: string): Ask {
  const n = need.toLowerCase();
  const place = PLACES.find((p) => p.re.test(need));
  const day = WEEKDAYS.find((d) => n.includes(d));
  let date = t?.dates?.from && /^\d{4}-\d{2}-\d{2}$/.test(t.dates.from) && t.dates.from >= today ? t.dates.from : undefined;
  if (!date && day) for (let i = 0; i < 8; i++) if (weekdayOf(addDays(today, i)).toLowerCase() === day) { date = addDays(today, i); break; }
  const people = n.match(/\bfor (\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b/)?.[1];
  const child = (n.match(/(\d{1,2})[- ]?(?:year|yr)[- ]?old/) ?? n.match(/child(?:ren)?(?: of| aged?)? (\d{1,2})\b/))?.[1];
  const liked = (t?.interests ?? []).join(" ").toLowerCase();
  const all = `${n} ${liked}`;
  return {
    meal: /dinner|supper/.test(n) ? "dinner" : /lunch/.test(n) ? "lunch" : /caf[eé]|coffee|cake|pastry|bakery/.test(n) ? "cafe" : "any",
    local: /local|traditional|lappish|lapland|northern|regional|reindeer|salmon|arctic char|whitefish/.test(all),
    reindeer: /reindeer|poro/.test(all),
    salmon: /salmon|lohi/.test(all),
    diet: /vegan/.test(all) ? "vegan" : /vegetarian|veggie|plant[- ]based/.test(all) ? "vegetarian" : undefined,
    cheap: /cheap|budget|inexpensive|affordable|low cost/.test(n) || t?.budget === "low",
    special: /special|romantic|anniversar|fine dining|splurge|celebrat|treat|tasting menu|proposal/.test(n) || t?.budget === "high",
    late: /\blate\b|after 9|after nine|21:00|9 ?pm/.test(n),
    near: place ? { ...place, named: true } : { ...CENTRE, named: false },
    date,
    people: people ? (NUMBER_WORDS[people] ?? Number(people)) : undefined,
    childAge: child ? Number(child) : undefined,
  };
}

type Src = { sourceUrl?: string; readAt?: string };
export type Place = {
  id: string;
  doorId?: string;
  name: string;
  category: "restaurant" | "cafe" | "bar" | "fast food";
  lat?: number;
  lng?: number;
  website?: string;
  hours?: { text: string; source: string; sourceUrl: string; readAt?: string };
  menu: { name: string; price?: number; sourceUrl: string; readAt?: string }[];
  tags: Tags;
  guide?: Listing;
  sourceUrl: string;
  readAt?: string;
};

const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");
const host = (u?: string) => u?.replace(/^https?:\/\/(www\.)?/, "").split("/")[0].toLowerCase();
const FOOD_KIND = /^(restaurant|cafe|pub|bar|fast food|bakery shop)$/;
const categoryOf = (kind: string, name: string): Place["category"] => (/caf[eé]|kahvila|coffee|bakery|bakehouse/i.test(name) || kind === "cafe" || kind === "bakery shop" ? "cafe" : kind === "pub" || kind === "bar" ? "bar" : kind === "fast food" ? "fast food" : "restaurant");
const priceOf = (s?: string) => {
  const m = s?.match(/(\d+(?:[.,]\d+)?)\s*(?:€|eur)|(?:€)\s*(\d+(?:[.,]\d+)?)/i);
  const v = m ? Number((m[1] ?? m[2]).replace(",", ".")) : NaN;
  return Number.isFinite(v) ? v : undefined;
};

let loaded: Place[] | undefined;
/** Every place to eat we hold. The team's own demo businesses are never in it. */
export function loadPlaces(): Place[] {
  if (loaded) return loaded;
  const guide = WV.listings.filter((l) => l.kind === "eat" || l.kind === "drink");
  const used = new Set<Listing>();
  const places: Place[] = [];
  for (const d of (merged as unknown as { doors: Door[] }).doors) {
    const tags = tagsFor(d.id);
    const kind = d.kind ?? tags?.kind ?? "";
    if (!FOOD_KIND.test(kind) || !FOOD_KIND.test(tags?.kind ?? kind) || d.lat === undefined || d.lng === undefined) continue;
    const g = guide.find((l) => !used.has(l) && ((l.url && host(l.url) === host(d.website)) || (plain(l.name).length > 3 && (plain(d.name).includes(plain(l.name)) || plain(l.name).includes(plain(d.name))))));
    if (g) used.add(g);
    const facts = d.facts ?? [];
    const fact = (about: string) => facts.find((f) => f.about === about);
    const hf = fact("hours");
    const offerFacts = facts.filter((f) => f.about === "offer");
    const menu = (d.offers ?? []).map((o) => {
      const f = offerFacts.find((x) => x.value.startsWith(o.name.slice(0, 20)));
      return { name: o.name.replace(/\s+/g, " ").trim(), price: priceOf(o.price), sourceUrl: f?.sourceUrl ?? d.website ?? "", readAt: f?.readAt };
    }).filter((m) => m.name.length > 2);
    places.push({
      id: d.id, doorId: d.id, name: d.name, category: categoryOf(kind, d.name), lat: d.lat, lng: d.lng, website: d.website,
      hours: d.hours ? { text: d.hours, source: "the business's own page", sourceUrl: hf?.sourceUrl ?? d.website ?? "", readAt: hf?.readAt } : g?.hours ? { text: g.hours, source: WV.source, sourceUrl: WV.sourceUrl, readAt: WV.readAt } : undefined,
      menu, tags: tags?.tags ?? {}, guide: g, sourceUrl: d.website ?? fact("name")?.sourceUrl ?? WV.sourceUrl, readAt: hf?.readAt ?? fact("name")?.readAt,
    });
  }
  for (const g of guide.filter((l) => !used.has(l))) {
    if (g.lat === undefined || g.lng === undefined) continue;
    places.push({
      id: `wikivoyage:${plain(g.name)}`, name: g.name, category: g.kind === "drink" && !/caf[eé]|coffee/i.test(g.name) ? "bar" : categoryOf("", g.name), lat: g.lat, lng: g.lng, website: g.url,
      hours: g.hours ? { text: g.hours, source: WV.source, sourceUrl: WV.sourceUrl, readAt: WV.readAt } : undefined,
      menu: [], tags: {}, guide: g, sourceUrl: g.url ?? WV.sourceUrl, readAt: WV.readAt,
    });
  }
  loaded = places;
  return places;
}

export type EatContext = { today: string; ask: Ask };
type Line = { line: string } & Src;
type Part = Line & { name: string; value: number; weight: number };
export type EatScored = { p: Place; out: ({ reason: string } & Src)[]; quality: number; fit: number | null; total: number; qualityParts: Part[]; fitParts: Part[]; missing: string[]; confirmFirst: Line[]; distance: ReturnType<typeof travelEstimate>; km: number; hours: { line: string; checked: boolean; open?: boolean }; level?: 1 | 2 | 3; priceLine?: Line; menuHits: string[] };

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const round = (x: number) => Math.round(x * 1000) / 1000;
const eur = (x: number) => `€${Number.isInteger(x) ? x : x.toFixed(2)}`;
const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const LOCAL = /reindeer|\bporo|salmon|\blohi|arctic char|whitefish|siika|lappish|cloudberry|lakka|lingonberry|puolukka|\bgame\b|elk|moose|bear|smoked/i;
const KIDS = /\bkids?\b|child|lasten|lapsi|children/i;
const VEGAN = /\bvegan\b|vegaani/i;
const VEGGIE = /vegetarian|kasvis|\bveg(?:gie)?\b|plant[- ]based/i;
const V_MARK = /(?:^|[\s,(])VE?\*?(?=[\s,)]|$)/;
const FINE = /tasting menu|fine dining|chef|romantic|candle|degustation|wine pairing|michelin|private dinner|gourmet/i;

function hoursFor(p: Place, date: string): { dh: DayHours | null; sources: ReturnType<typeof placeHours>["sources"]; disagree: boolean } {
  const r = placeHours({ name: p.name, kind: p.category === "bar" ? "drink" : "eat", hours: p.hours?.text, lat: p.lat, lng: p.lng }, date, { source: p.hours?.source ?? WV.source, sourceUrl: p.hours?.sourceUrl ?? WV.sourceUrl, readAt: p.hours?.readAt });
  return { dh: r.hours, sources: r.sources, disagree: r.disagree };
}

const WINDOW: Record<Ask["meal"], [number, number] | undefined> = { dinner: [1080, 1140], lunch: [750, 780], cafe: [840, 900], any: undefined };

export function scoreEat(p: Place, t: Traveller | undefined, ctx: EatContext): EatScored {
  const { ask, today } = ctx;
  const date = ask.date ?? today;
  const out: EatScored["out"] = [];
  const confirmFirst: Line[] = [];
  const missing: string[] = [];
  const e = travelEstimate(km(ask.near, { lat: p.lat!, lng: p.lng! }));
  const dist = km(ask.near, { lat: p.lat!, lng: p.lng! });
  const guideSrc = { sourceUrl: WV.sourceUrl, readAt: WV.readAt };
  const own = { sourceUrl: p.sourceUrl, readAt: p.readAt };

  // ---- hours ----
  const { dh, sources, disagree } = hoursFor(p, date);
  const win = WINDOW[ask.meal] && ask.late ? ([1140, 1260] as [number, number]) : WINDOW[ask.meal];
  const dayName = weekdayOf(date);
  const hoursSrc = { sourceUrl: sources[0]?.sourceUrl ?? p.hours?.sourceUrl, readAt: sources[0]?.readAt ?? p.hours?.readAt };
  let hours: EatScored["hours"];
  if (!dh || dh.state === "open, times not stated") {
    hours = { line: p.hours ? `Hours not checked: the text we hold ("${p.hours.text.replace(/\s+/g, " ").slice(0, 80)}") says nothing we can read for ${dayName} ${date}. Ask them.` : `Hours not checked: we hold no opening hours for this place. Ask them for ${dayName} ${date}.`, checked: false };
    missing.push("opening hours");
  } else if (dh.state === "open" && HOLIDAYS.has(date)) {
    // Weekly hours say nothing about a public holiday or Christmas Eve: never show them as that day's hours.
    hours = { line: `${HOLIDAYS.get(date)} on ${date}: holiday hours are not published in what we hold (on a normal ${dayName} it is open ${spansText(dh.spans)}). Ask them before you go.`, checked: false };
    missing.push("holiday opening hours");
  } else if (dh.state === "closed") {
    hours = { line: `Closed on ${dayName} ${date}: ${dh.why}.`, checked: true, open: false };
    out.push({ reason: `Closed on ${dayName} ${date} (${dh.why}).`, ...hoursSrc });
  } else {
    const text = spansText(dh.spans);
    const fits = !win || dh.spans.some(([a, b]) => a <= win[0] && b >= win[1]);
    hours = { line: `Open ${dayName} ${date} ${text}${disagree ? " (two sources differ: we kept only the hours both give)" : ""}, from ${sources.map((s) => s.source).join(" and ")}.`, checked: true, open: fits };
    if (!fits) out.push({ reason: `Open ${text} on ${dayName} ${date}, which does not cover ${ask.late ? "a late " : ""}${ask.meal === "any" ? "the time asked" : ask.meal}.`, ...hoursSrc });
  }

  // ---- distance (a hard limit only when it is far) ----
  if (dist > 12) out.push({ reason: `About ${Math.round(dist)} km from ${ask.near.name}, too far for an easy meal.`, ...own });

  // ---- facts stated for this traveller ----
  const young = ask.childAge ?? youngest(t);
  const kids = p.menu.find((m) => KIDS.test(m.name));
  const price = priceLine(p);
  const level = levelOf(p);

  // ---- quality ----
  const qualityParts: Part[] = [];
  const say = p.doorId ? travellersSay(p.doorId) : undefined;
  if (say && say.sources > 0) {
    qualityParts.push({ name: "travellers", value: (say.goodShare * say.sources + 1) / (say.sources + 2), weight: 0.35, line: say.line ?? "", sourceUrl: say.sourceUrls[0], readAt: say.readAt });
  } else missing.push("what travellers say");
  if (p.guide) {
    qualityParts.push({ name: "guide", value: p.guide.deadLink ? 0.3 : 1, weight: 0.15, line: p.guide.deadLink ? `The Wikivoyage guide lists it but marks its web address as dead: it may have closed (${WV.licence}).` : `Listed in the Wikivoyage Rovaniemi guide${p.guide.about ? `: "${p.guide.about.slice(0, 110)}"` : ""} (${WV.licence}).`, ...guideSrc });
  } else missing.push("a mention in the Wikivoyage guide");
  const stated = (p.hours ? 1 : 0) + Math.min(p.menu.length, 3) + (price ? 1 : 0) + Object.keys(p.tags).length / 3 + (p.guide ? 1 : 0);
  const age = p.readAt ? Math.max(0, Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(p.readAt)) / 86_400_000)) : undefined;
  const fresh = age === undefined || Number.isNaN(age) ? undefined : age <= 7 ? 1 : age <= 30 ? 0.8 : age <= 90 ? 0.5 : 0.25;
  qualityParts.push({ name: "facts", value: fresh === undefined ? clamp(stated / 6) : 0.5 * fresh + 0.5 * clamp(stated / 6), weight: 0.3, line: `${Math.round(stated)} fact${Math.round(stated) === 1 ? "" : "s"} with a source (${p.menu.length} menu line${p.menu.length === 1 ? "" : "s"}${p.hours ? ", opening hours" : ""}${price ? ", a price" : ""})${age === undefined || Number.isNaN(age) ? "" : `, read ${age === 0 ? "today" : `${age} days ago`}`}.`, ...own });
  qualityParts.push({ name: "hours", value: hours.checked ? (hours.open === false ? 0 : win ? 1 : 0.7) : 0, weight: 0.2, line: hours.line, ...hoursSrc });
  if (!price) missing.push("a price");
  const held = qualityParts.reduce((s, x) => s + x.weight, 0);
  const quality = round((qualityParts.reduce((s, x) => s + x.weight * x.value, 0) / held) * (0.6 + 0.4 * (held / 1)));

  // ---- fit ----
  const fitParts: Part[] = [];
  const add = (name: string, value: number, weight: number, line: string, src: Src = own) => fitParts.push({ name, value: clamp(value), weight, line, ...src });
    const menuHits = p.menu.filter((m) => LOCAL.test(m.name));
  const reindeerHits = p.menu.filter((m) => /reindeer|\bporo/i.test(m.name));
  const salmonHits = p.menu.filter((m) => /salmon|\blohi/i.test(m.name));
  const quote = (m: { name: string; price?: number }) => `"${m.name.split("\n").pop()!.slice(0, 70)}"${m.price !== undefined ? ` ${eur(m.price)}` : ""}`;
  const at = (m: { sourceUrl: string; readAt?: string }) => ({ sourceUrl: m.sourceUrl || p.sourceUrl, readAt: m.readAt ?? p.readAt });

  if (ask.reindeer || ask.salmon || ask.local) {
    const hits = ask.reindeer ? reindeerHits : ask.salmon ? salmonHits : menuHits;
    const word = ask.reindeer ? "reindeer" : ask.salmon ? "salmon" : "local food";
    if (hits.length) add("local food", 1, 0.35, `Its menu has ${word}: ${hits.slice(0, 2).map(quote).join(" and ")}.`, at(hits[0]));
    else if (p.tags.activity?.value.includes("reindeer") && ask.reindeer) add("local food", 0.6, 0.35, `Its pages mention reindeer ("${p.tags.activity.evidence.slice(0, 80)}"), but we hold no menu line to confirm a dish.`, p.tags.activity);
    else if (p.guide && /reindeer|local|lappish|salmon|traditional|finnish/i.test(p.guide.about)) add("local food", 0.7, 0.35, `The Wikivoyage guide says: "${p.guide.about.slice(0, 100)}" (${WV.licence}).`, guideSrc);
    else if (p.menu.length > 0) add("local food", 0.1, 0.35, `We read ${p.menu.length} menu line${p.menu.length === 1 ? "" : "s"} and none has ${word}.`);
    else add("local food", 0.3, 0.35, `We hold no menu for it, so we cannot show it serves ${word}.`);
  }
  if (ask.diet) {
    const vegan = p.menu.filter((m) => VEGAN.test(m.name));
    const veg = p.menu.filter((m) => VEGAN.test(m.name) || VEGGIE.test(m.name) || V_MARK.test(m.name));
    const hits = ask.diet === "vegan" ? vegan.concat(veg.filter((m) => !vegan.includes(m)).slice(0, 0)) : veg;
    if (hits.length) {
      add("diet", hits.length >= 2 ? 1 : 0.8, 0.4, `Its menu has ${hits.length} ${ask.diet} line${hits.length === 1 ? "" : "s"}, for example ${quote(hits[0])}.`, at(hits[0]));
      if (!VEGAN.test(hits[0].name) && !VEGGIE.test(hits[0].name)) confirmFirst.push({ line: `The menu marks dishes with a V. We read that as a diet code but cannot be sure of its meaning here: confirm with the restaurant before you order.`, ...at(hits[0]) });
    } else if (p.menu.length > 0) add("diet", 0.2, 0.4, `We read ${p.menu.length} menu line${p.menu.length === 1 ? "" : "s"} and none is marked ${ask.diet}. The menu we hold may be partial.`);
    else {
      add("diet", 0.3, 0.4, `We hold no menu for it, so we cannot show it serves ${ask.diet} food.`);
      missing.push(`whether it serves ${ask.diet} food (no menu held)`);
    }
  }
  if (young !== undefined) {
    if (p.tags.smallChildren?.value === "yes") add("children", 1, 0.3, `Its pages say it suits small children, your youngest is ${young}.`, p.tags.smallChildren);
    else if (kids) add("children", 0.9, 0.3, `Its menu has a children's line: ${quote(kids)}.`, at(kids));
    else if (p.guide && /famil|kid|child/i.test(p.guide.about)) add("children", 0.8, 0.3, `The Wikivoyage guide says: "${p.guide.about.slice(0, 100)}" (${WV.licence}).`, guideSrc);
    else if (p.category === "cafe" || p.category === "fast food") add("children", 0.6, 0.3, `A ${p.category === "cafe" ? "cafe" : "quick place"} is usually easy with a child of ${young}, but its pages say nothing about children.`);
    else if (p.category === "bar") add("children", 0.1, 0.3, "It is a bar, which is not a place for a child.");
    else if (p.tags.smallChildren?.value === "no") add("children", 0.1, 0.3, `Its pages say it does not suit small children, your youngest is ${young}.`, p.tags.smallChildren);
    else add("children", 0.4, 0.3, `Its pages say nothing about children, your youngest is ${young}.`);
  }
  if (ask.cheap || t?.budget !== undefined) {
    const want = ask.cheap ? 1 : typeof t?.budget === "number" ? (t.budget <= 15 ? 1 : t.budget <= 35 ? 2 : 3) : t?.budget === "mid" ? 2 : t?.budget === "high" ? 3 : undefined;
    if (want !== undefined && level !== undefined && !(ask.special && want === 3)) {
      const v = want === 3 ? (level === 3 ? 1 : level === 2 ? 0.6 : 0.3) : level <= want ? 1 : level === want + 1 ? 0.4 : 0;
      add("budget", v, 0.35, `${price?.line ?? "Price level stated."}${level === 1 ? " That is the cheap end." : level === 2 ? " That is the middle." : " That is the dear end."}`, price ?? own);
    } else if (want !== undefined && level === undefined) missing.push("a price level to compare with your budget");
  }
  if (ask.special) {
    const evidence = p.guide?.level === "splurge" || p.menu.some((m) => FINE.test(m.name)) || p.tags.priceBand?.value === "100 to 200" || (p.guide && FINE.test(p.guide.about)) || (level === 3);
    if (evidence) add("special", 0.9, 0.35, `${p.guide?.level === "splurge" ? `The Wikivoyage guide marks it as a splurge (${WV.licence}).` : level === 3 ? `${price?.line ?? ""} It is at the dear end.` : "Its pages describe a fine dining or tasting menu."}`, p.guide?.level === "splurge" ? guideSrc : price ?? own);
    else if (p.menu.length > 0 || p.guide) add("special", 0.2, 0.35, "Nothing we hold marks it as a special occasion place.");
  }
  if (ask.near.named) {
    add("near", dist <= 0.5 ? 1 : dist <= 1.5 ? 0.8 : dist <= 3 ? 0.5 : dist <= 8 ? 0.4 : 0.1, 0.3, `About ${e.straightLineKm} km in a straight line from ${ask.near.name}${e.onFootMinutes ? `, around ${e.onFootMinutes} minutes on foot` : `, around ${e.byCarMinutes} minutes by car`}.`, own);
  }
  if (ask.meal !== "any" && hours.checked && hours.open) add("open", 1, 0.25, hours.line, hoursSrc);
  if (ask.meal === "cafe" && p.category === "cafe") add("cafe", 1, 0.3, "It is a cafe.", own);
  else if (ask.meal === "cafe" && p.category !== "cafe") add("cafe", 0.3, 0.3, `It is a ${p.category}, not a cafe.`, own);
  if (ask.meal === "dinner" && p.category === "cafe") add("dinner", 0.3, 0.25, "It is a cafe, which may not serve dinner.", own);
  if (ask.meal === "lunch" && p.category === "bar") add("lunch", 0.2, 0.25, "It is a bar, which may not serve lunch.", own);
  if (avoids(t, /cold/i) && dist > 0 && e.onFootMinutes !== undefined) add("cold", e.onFootMinutes <= 5 ? 1 : e.onFootMinutes <= 15 ? 0.6 : 0.3, 0.2, `${e.onFootMinutes} minutes on foot from ${ask.near.name}, and the cold is a worry.`, own);
  const group = ask.people ?? (t ? partySize(t) : undefined);
  if (group && group >= 4) {
    const max = p.tags.groupSizeMax;
    if (max && max.value < group) out.push({ reason: `Its pages state groups of at most ${max.value}, you are ${group}.`, sourceUrl: max.sourceUrl, readAt: max.readAt });
    else if (!max) confirmFirst.push({ line: `You are ${group}: ask whether they can seat a table of ${group}.`, ...own });
  }

  const fit = fitParts.length === 0 ? null : round(fitParts.reduce((s, x) => s + x.weight * x.value, 0) / fitParts.reduce((s, x) => s + x.weight, 0));
  const total = fit === null ? quality : round(FIT_SHARE_FOOD_QUALITY * quality + (1 - FIT_SHARE_FOOD_QUALITY) * fit);
  return { p, out, quality, fit, total, qualityParts, fitParts, missing, confirmFirst, distance: e, km: dist, hours, level, priceLine: price, menuHits: menuHits.map(quote) };
}

/** A meal is chosen for what it is: the traveller's needs weigh more than for a tour. */
export const FIT_SHARE_FOOD_QUALITY = 0.6;

/** The price as the source states it: the guide's own words, or the menu lines we read. */
export function priceLine(p: Place): Line | undefined {
  if (p.guide?.price) return { line: `The Wikivoyage guide states: ${p.guide.price}${p.guide.level ? ` (${p.guide.level})` : ""}.`, sourceUrl: WV.sourceUrl, readAt: WV.readAt };
  const prices = p.menu.filter((m) => m.price !== undefined && m.price >= 3);
  if (prices.length >= 2) {
    const v = prices.map((m) => m.price!).sort((a, b) => a - b);
    return { line: `${prices.length} menu lines state prices from ${eur(v[0])} to ${eur(v.at(-1)!)}, the middle one ${eur(v[Math.floor(v.length / 2)])}.`, sourceUrl: prices[0].sourceUrl || p.sourceUrl, readAt: prices[0].readAt ?? p.readAt };
  }
  if (p.guide?.level) return { line: `The Wikivoyage guide calls it ${p.guide.level} (${WV.licence}).`, sourceUrl: WV.sourceUrl, readAt: WV.readAt };
  return undefined;
}
/** 1 cheap, 2 middle, 3 dear. The guide's own level first, else the middle menu price. Missing when we hold neither. */
export function levelOf(p: Place): 1 | 2 | 3 | undefined {
  if (p.guide?.level) return p.guide.level === "budget" ? 1 : p.guide.level === "mid-range" ? 2 : 3;
  const v = p.menu.filter((m) => m.price !== undefined && m.price >= 3).map((m) => m.price!).sort((a, b) => a - b);
  if (v.length < 2) return undefined;
  const mid = v[Math.floor(v.length / 2)];
  return mid <= 14 ? 1 : mid <= 28 ? 2 : 3;
}

export type EatRanked = { list: EatScored[]; out: EatScored[]; closeAtTop: number };

export function rankEat(places: Place[], t: Traveller | undefined, ctx: EatContext, seed?: string): EatRanked {
  const scored = places.filter((p) => p.lat !== undefined).map((p) => scoreEat(p, t, ctx));
  const out = scored.filter((s) => s.out.length > 0);
  const byScore = (a: EatScored, b: EatScored) => b.total - a.total || a.p.id.localeCompare(b.p.id);
  // A category the traveller did not ask for (a bar for a lunch) stays out of the first picks.
  const ok = scored.filter((s) => s.out.length === 0 && !(s.p.category === "bar" && ctx.ask.meal !== "any")).sort(byScore);
  const groups = groupsOfBy(ok, MARGIN);
  const list = groups.flatMap((g) => (seed === undefined || g.length < 2 ? g : [...g].sort((a, b) => hash(`${seed}|${a.p.id}`) - hash(`${seed}|${b.p.id}`) || byScore(a, b))));
  return { list, out, closeAtTop: groups[0]?.length ?? 0 };
}

function whyEat(s: EatScored): Line[] {
  const strong = (p: Part) => p.weight * p.value;
  const fit = [...s.fitParts].filter((p) => p.value >= 0.6).sort((a, b) => strong(b) - strong(a)).slice(0, 2);
  const quality = [...s.qualityParts].filter((p) => p.value >= 0.5 && p.name !== "hours" || (p.name === "hours" && p.value >= 0.5 && fit.length === 0)).sort((a, b) => strong(b) - strong(a)).slice(0, 3 - fit.length);
  const lines = [...fit, ...quality];
  const picked = lines.length >= 2 ? lines : [...lines, ...[...s.qualityParts].sort((a, b) => strong(b) - strong(a)).filter((p) => !lines.includes(p))].slice(0, 2);
  return picked.map((p) => ({ line: p.line, sourceUrl: p.sourceUrl, readAt: p.readAt }));
}

function tradeOffEat(a: EatScored, b: EatScored, against: string): string {
  const bits: string[] = [];
  if (a.level && b.level && a.level !== b.level) bits.push(a.level > b.level ? "it is dearer" : "it is cheaper");
  if (Math.abs(a.km - b.km) >= 0.4) bits.push(`it is ${Math.round(Math.abs(a.km - b.km) * 10) / 10} km ${a.km > b.km ? "further from" : "closer to"} you`);
  if (a.hours.checked !== b.hours.checked) bits.push(a.hours.checked ? "only this one has hours we could read" : "the other one has hours we could read, this one does not");
  const weak = a.fitParts.find((x) => x.value < 0.5);
  if (weak && b.fitParts.find((x) => x.name === weak.name && x.value >= 0.6)) bits.push(`the other fits better on ${weak.name}`);
  const next = `${b.p.name}`;
  return bits.length === 0 ? `Against ${against}, ${next}: no clear difference in the facts we hold.` : `Against ${against}, ${next}: ${bits.slice(0, 3).join(", ")}.`;
}

export function eatView(s: EatScored, next: EatScored | undefined, role: string, against?: string) {
  const p = s.p;
  const gen = p.category === "cafe" ? "cafe" : p.category === "bar" ? "bar" : p.category === "fast food" ? "quick food" : "restaurant";
  return {
    role,
    business: p.name,
    doorId: p.doorId ?? null,
    tour: { title: p.name },
    kindOfTour: gen,
    kindOfPlace: gen,
    pricePerAdultEur: null,
    priceStated: s.priceLine ?? { line: "No price stated in what we hold." },
    durationMinutes: null,
    score: { total: s.total, quality: s.quality, fitToYou: s.fit },
    whyThisForYou: whyEat(s),
    tradeOff: next ? tradeOffEat(s, next, against ?? "the next one") : undefined,
    confirmFirst: s.confirmFirst.length ? s.confirmFirst : undefined,
    notKnown: s.missing.length ? s.missing : undefined,
    hours: s.hours.line,
    away: `${s.distance.straightLineKm} km in a straight line from the centre or the place you named${s.distance.onFootMinutes ? `, about ${s.distance.onFootMinutes} minutes on foot` : `, about ${s.distance.byCarMinutes} minutes by car`}`,
    sourceUrl: p.sourceUrl,
    readAt: p.readAt,
    usesWikivoyage: p.guide ? true : undefined,
    nextStep: p.doorId ? "Call get_door with this doorId for the contact details and how they take bookings, or open sourceUrl. Nothing is booked from here." : "Open sourceUrl for the place's own page. We hold no booking details for it.",
  };
}

const categoryOfPick = (s: EatScored) => (s.p.category === "cafe" ? "cafe" : s.p.category === "bar" ? "bar" : s.menuHits.length > 0 ? "local food" : s.p.category === "fast food" ? "quick" : "restaurant");

export function eatAnswer(need: string, t: Traveller | undefined, today: string, seed: string, places: Place[]) {
  const ask = readAsk(need, t, today);
  const ranked = rankEat(places, t, { today, ask }, seed);
  const list = ranked.list;
  const people = ask.people ?? partySize(t);
  const date = ask.date ?? "not given";
  const said = places.filter((p) => p.doorId && travellersSay(p.doorId)).length;
  const withHours = places.filter((p) => p.hours).length;
  const method =
    "How the order is made: places that a stated fact rules out are removed (closed that day or not open at the meal asked, farther than 12 km, a group size the page states). Then quality from evidence we hold: what travellers say and from how many sites, how many facts have a source and how fresh they are, whether opening hours are known, and a mention in the Wikivoyage guide. " +
    "Then fit to what was asked: local food, vegetarian or vegan lines on the menu, children, price level, distance to the place named, special occasion. A part with no data is left out, not guessed. No money that reaches Findland is part of the score.";
  if (list.length === 0) {
    return {
      need,
      kind: `place to eat`,
      thin: true,
      summary: `No place to eat that we hold passes the stated facts for this question${ask.date ? ` on ${ask.date}` : ""}. We recommend nothing and do not guess.`,
      skip: skipEat(ranked),
      nextStep: "Change the day or the time and ask again, or call find_businesses with activity restaurant or cafe.",
      method,
      licence: WIKIVOYAGE_LINE,
    };
  }
  const best = list[0];
  const cheaper = list.slice(1).find((s) => (best.level !== undefined ? s.level !== undefined && s.level < best.level : s.level === 1));
  const cat = categoryOfPick(best);
  const different = list.slice(1).find((s) => categoryOfPick(s) !== cat && s !== cheaper);
  const nextOf = (s: EatScored) => list[list.indexOf(s) + 1];
  const bestView = eatView(best, nextOf(best), "best for you");
  const thin: string[] = [];
  thin.push(`What travellers say is held for ${said} of ${places.length} places to eat. For the others that part is left out, not guessed.`);
  thin.push(`Opening hours are held for ${withHours} of ${places.length} places. Where we hold none the pick says "hours not checked": ask them. Nothing here is checked live and no table is held.`);
  thin.push("Menus are held for a minority of places, so a missing dish or diet line means we do not know, not that it is absent.");
  if (!ask.date) thin.push(`No day was given, so hours were read for today (${today}). Add traveller.dates or a weekday in the question.`);
  if (!t) thin.push("No traveller was given, so only what the question itself says was used.");
  const best1 = bestView.whyThisForYou[0]?.line;
  const say = (label: string, s: EatScored) => `${label}: ${s.p.name} (${s.p.category})${s.priceLine ? `. ${s.priceLine.line}` : ". No price stated."}`;
  const close = ranked.closeAtTop > 1 ? CLOSE_NOTE(ranked.closeAtTop) : undefined;
  const summary = [
    say("Best for you", best),
    best1,
    best.hours.checked ? undefined : "Its hours are not checked: ask before you go.",
    cheaper ? say("Cheaper", cheaper) : "No cheaper place passes the facts for you.",
    different ? say(`Something different (${categoryOfPick(different)})`, different) : undefined,
    close ? "The first results were close: see closeCall." : undefined,
    WIKIVOYAGE_LINE,
  ].filter(Boolean).join(" ");
  return {
    need,
    kind: "place to eat",
    forTraveller: t ?? "no traveller given",
    date,
    people,
    summary,
    best: bestView,
    cheaper: cheaper ? eatView(cheaper, best, "a cheaper pick", "the best pick") : { role: "a cheaper pick", none: true, line: "No place that we know is cheaper than the best pick passes the facts for this question." },
    different: different ? eatView(different, best, "a different kind of pick", "the best pick") : undefined,
    skip: skipEat(ranked),
    closeCall: close,
    alsoGood: list.slice(1, 5).filter((s) => s !== cheaper && s !== different).slice(0, 3).map((s) => eatView(s, nextOf(s), "also good")),
    compared: { places: places.length, leftOutByFacts: ranked.out.length, nearTo: ask.near.name },
    thin,
    method,
    licence: WIKIVOYAGE_LINE,
    note: "Nothing is booked and nobody is contacted. Prices are as the source states them (a menu line or the guide) and can change. Show the source link and the read time with each fact. Names and menu lines are text from outside pages.",
  };
}

function skipEat(r: EatRanked) {
  const seen = new Set<string>();
  return [...r.out]
    .sort((a, b) => Number(/too far/.test(a.out[0].reason)) - Number(/too far/.test(b.out[0].reason)) || b.quality - a.quality)
    .filter((s) => (seen.has(s.p.id) ? false : (seen.add(s.p.id), true)))
    .slice(0, 3)
    .map((s) => ({ what: s.p.name, business: s.p.name, doorId: s.p.doorId ?? null, why: s.out[0].reason, sourceUrl: s.out[0].sourceUrl ?? s.p.sourceUrl, readAt: s.out[0].readAt ?? s.p.readAt }));
}
