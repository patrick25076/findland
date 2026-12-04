import { z } from "zod";
import file from "../../data/towns/rovaniemi.tags.json";
import type { OfferTags } from "@/tags/offer-tags";
import { doorsWithOfferTags, offersOf, relevantOffers, withoutOfferFields } from "@/tags/offers";
import { ACTIVITIES, activityFromKind, type Activity, type Tags, type TagsFile } from "@/tags/tags";

// Filters on find_businesses, read from data/towns/rovaniemi.tags.json. A business matches a filter only when
// its own pages state it. "Not stated" is never treated as a yes.

const tagsFile = file as unknown as TagsFile;

export const TagFilterShape = {
  activity: z.enum(ACTIVITIES).optional().describe("Only this kind of activity or place, e.g. husky, reindeer, restaurant, sauna, place to stay"),
  maxPriceEur: z.number().positive().optional().describe("Lowest adult price on the business's pages is at most this many euros"),
  freeOnly: z.boolean().optional().describe("true: only businesses whose pages say it is free of charge"),
  goodWithSmallChildren: z.boolean().optional().describe("true: only businesses whose pages say it suits small children (under 7)"),
  childAge: z.number().int().min(0).max(17).optional().describe("Age in years of the youngest child: leaves out businesses whose stated minimum age is higher"),
  setting: z.enum(["indoor", "outdoor"]).optional().describe("indoor or outdoor"),
  pickupIncluded: z.boolean().optional().describe("true: only businesses whose pages say pickup from the hotel is included"),
  season: z.enum(["winter", "summer"]).optional().describe("Runs in this season"),
  language: z.string().optional().describe('Language the guiding or service is given in, e.g. "english", "german"'),
  maxDurationHours: z.number().positive().optional().describe("Has an activity that takes at most this many hours"),
  groupSize: z.number().int().positive().optional().describe("Takes a group of this many people"),
  noCarNeeded: z.boolean().optional().describe("true: only businesses whose pages say you can get there without your own car"),
};
export const TagFilters = z.object(TagFilterShape);
export type TagFilters = z.infer<typeof TagFilters>;
type Key = keyof TagFilters;

export const tagsBuiltAt = tagsFile.builtAt;
export const tagCounts = tagsFile.counts;

export function tagsFor(doorId: string): { tags: Tags; kind?: string } | undefined {
  const d = tagsFile.doors[doorId];
  return d ? { tags: d.tags, kind: d.kind } : undefined;
}

/** Ids of the businesses whose pages state a match for every filter. */
export function idsMatching(filters: TagFilters): string[] {
  return [...new Set([...Object.keys(tagsFile.doors), ...doorsWithOfferTags()])].filter((id) => matchAll(id, filters).match === "yes");
}

// ---- what a guest's own words ask for, read carefully: a filter is set only on a plain signal ----
const PLACE_WORDS: [RegExp, Activity][] = [
  [/\brestaurants?\b|\bravintola|place to eat|somewhere to eat|where to eat/i, "restaurant"],
  [/\bcaf[eé]s?\b|\bkahvila|coffee shop/i, "cafe"],
  [/\bpubs?\b|\bbars?\b/i, "bar"],
  [/\bmuseums?\b|\bmuseo/i, "museum or culture"],
];
// With one of these words the guest wants the activity, and the place word is a detail ("reindeer farm with a restaurant").
const ACTIVITY_HEAD = /safari|\btour|\bride|\bfarm\b|excursion|\btrip\b/i;

// The activity a guest names. Used softly: it only leaves out a business whose pages show it does something else.
const TOUR_WORDS: [RegExp, Activity][] = [
  [/husky|huskies|sled ?dog|dog ?sled/i, "husky"],
  [/reindeer/i, "reindeer"],
  [/snowmobile/i, "snowmobile"],
  [/northern lights|aurora/i, "northern lights"],
  [/ice fishing/i, "ice fishing"],
  [/snowshoe/i, "snowshoe or hiking"],
  [/\bsauna/i, "sauna"],
  [/horse/i, "horse riding"],
];
// Kinds of place. A business is one of these only when it is among its first two activities.
const PLACES = new Set<Activity>(["restaurant", "cafe", "bar", "museum or culture", "place to stay", "shop"]);

/** strictPlace: the guest named a kind of place, so only that kind is shown. */
export function filtersFromQuery(query: string): TagFilters & { strictPlace?: boolean } {
  const q = query.toLowerCase();
  const f: TagFilters & { strictPlace?: boolean } = {};
  const place = ACTIVITY_HEAD.test(q) ? undefined : PLACE_WORDS.find(([re]) => re.test(q));
  if (place) {
    f.activity = place[1];
    f.strictPlace = true;
  } else {
    const named = TOUR_WORDS.filter(([re]) => re.test(q));
    if (named.length === 1) f.activity = named[0][1];
  }
  if (/\bfree\b(?! (cancel|pick|transfer|wifi|parking))|no cost|free of charge|\bilmai|gratis/i.test(q)) f.freeOnly = true;
  if (/\bindoors?\b|\binside\b|sisätil/i.test(q)) f.setting = "indoor";
  else if (/\boutdoors?\b|\boutside\b|ulkoil/i.test(q)) f.setting = "outdoor";
  if (/small (child|kid)|young (child|kid)|toddler|\bbaby\b|\bbabies\b|pienten lasten/i.test(q)) f.goodWithSmallChildren = true;
  const age = q.match(/\b(\d{1,2})[- ]?(?:year|yr)s?[- ]?old\b/);
  if (age && Number(age[1]) <= 17) f.childAge = Number(age[1]);
  if (/pick[- ]?up included|with (hotel )?pick[- ]?up|hotel pick[- ]?up|pickup from (the|my|our) hotel/i.test(q)) f.pickupIncluded = true;
  if (/without (a |my |our )?car|no car|don'?t have a car|by bus|on foot/i.test(q)) f.noCarNeeded = true;
  const price = q.match(/(?:under|below|less than|max(?:imum)?|up to)\s*(?:€|eur |euro )?\s*(\d{1,4})\s*(?:€|eur|euro)/);
  if (price) f.maxPriceEur = Number(price[1]);
  const hours = q.match(/(?:under|below|less than|shorter than|max(?:imum)?|up to|at most|no longer than)\s*(\d{1,2}(?:\.\d)?)\s*(?:h\b|hours?|hrs?)/);
  if (hours) f.maxDurationHours = Number(hours[1]);
  const group = q.match(/group of (\d{1,3})|for (\d{1,3}) (?:people|persons|adults|guests)|\b(\d{1,3}) (?:people|persons|guests)\b/);
  const size = group ? Number(group[1] ?? group[2] ?? group[3]) : 0;
  if (size > 1) f.groupSize = size;
  return f;
}

type Match = "yes" | "no" | "not stated";

function one(key: Key, want: unknown, tags: Tags, kind?: string): Match {
  const yn = (v: boolean | undefined): Match => (v === undefined ? "not stated" : v ? "yes" : "no");
  switch (key) {
    case "activity": {
      const fromKind = activityFromKind(kind);
      const list = tags.activity?.value;
      // The first two activities are what the business mainly is. A tour agency that mentions dinner is not a restaurant.
      const main = PLACES.has(want as Activity) ? list?.slice(0, 2) : list;
      if (main?.includes(want as Activity) || fromKind === want) return "yes";
      return list || fromKind ? "no" : "not stated";
    }
    case "freeOnly":
      return want ? yn(tags.priceFromEur && tags.priceFromEur.value === 0) : "yes";
    case "maxPriceEur":
      // A lowest price above the limit is a sure no. Below it, the adult price is still unknown.
      if (tags.priceFromEur?.lowest) return tags.priceFromEur.value > (want as number) ? "no" : "not stated";
      return yn(tags.priceFromEur && tags.priceFromEur.value <= (want as number));
    case "goodWithSmallChildren":
      if (!want) return "yes";
      if (tags.smallChildren?.value === "yes") return "yes";
      if (tags.smallChildren?.value === "no" || (tags.minimumAge && tags.minimumAge.value >= 7)) return "no";
      return "not stated";
    case "childAge":
      if (tags.minimumAge) return yn(tags.minimumAge.value <= (want as number));
      if (tags.smallChildren?.value === "yes") return "yes";
      return "not stated";
    case "setting":
      return yn(tags.setting && (tags.setting.value === want || tags.setting.value === "both"));
    case "pickupIncluded":
      return want ? yn(tags.hotelPickup && tags.hotelPickup.value === "yes") : "yes";
    case "season":
      return yn(tags.season && (tags.season.value === want || tags.season.value === "all year"));
    case "language":
      return yn(tags.languages && tags.languages.value.includes(String(want).toLowerCase()));
    case "maxDurationHours":
      return yn(tags.duration && tags.duration.value.minHours <= (want as number));
    case "groupSize":
      return yn(tags.groupSizeMax && tags.groupSizeMax.value >= (want as number));
    case "noCarNeeded":
      if (!want) return "yes";
      if (tags.needsCar?.value === "no" || tags.hotelPickup?.value === "yes") return "yes";
      return tags.needsCar?.value === "yes" ? "no" : "not stated";
  }
}

function matchTagsWith(tags: Tags, filters: TagFilters, kind: string | undefined, skip?: Key): { match: Match; notStated: Key[] } {
  const notStated: Key[] = [];
  for (const key of Object.keys(filters) as Key[]) {
    if (filters[key] === undefined || key === skip) continue;
    const m = one(key, filters[key], tags, kind);
    if (m === "no") return { match: "no", notStated: [] };
    if (m === "not stated") notStated.push(key);
  }
  return { match: notStated.length ? "not stated" : "yes", notStated };
}

/** The same check on a set of tags that is not in the file, such as one row of a compare table. */
export const matchTags = (tags: Tags, filters: TagFilters) => matchTagsWith(tags, filters, undefined);

// The filters a single tour answers. A business level value would be wrong here: the cheapest thing a
// business sells is not the price of the tour that was asked for.
const TOUR_KEYS: Key[] = ["maxPriceEur", "freeOnly", "childAge", "setting", "pickupIncluded", "season", "maxDurationHours", "groupSize"];

export type MatchResult = { match: Match; notStated: Key[]; offer?: OfferTags };

/**
 * yes: stated for every filter. no: stated otherwise for one. Else not stated, with the list of what is missing.
 * When we hold tags for the business's tours, a tour filter is answered by the best tour of the activity asked
 * for, and never by the business as a whole. With no tour tags the business level tags answer, as before.
 */
export function matchAll(doorId: string, filters: TagFilters, fallbackKind?: string, tourActivity?: Activity): MatchResult {
  const known = tagsFor(doorId);
  const business = known?.tags ?? {};
  const kind = known?.kind ?? fallbackKind;
  const asksTour = TOUR_KEYS.some((k) => filters[k] !== undefined && filters[k] !== false);
  if (!asksTour || offersOf(doorId).length === 0) return matchTagsWith(business, filters, kind);

  // tourActivity: the activity the guest's words name, when it is not a filter itself. It still picks the tour.
  const wanted = filters.activity ?? tourActivity;
  const activity = wanted && !PLACES.has(wanted) ? wanted : undefined;
  const base = withoutOfferFields(business);
  // An age question is answered by the tour's own minimum age, not by "children welcome" somewhere on the site.
  if (filters.childAge !== undefined) delete base.smallChildren;
  const tours = relevantOffers(doorId, activity);
  // We hold this business's tours and none is the activity asked for: the tour fields stay unknown.
  if (tours.length === 0) return matchTagsWith(base, filters, kind);

  let best: MatchResult | undefined;
  const rank = (r: MatchResult) => (r.match === "yes" ? 2 : r.match === "not stated" ? 1 : 0);
  const price = (r: MatchResult) => r.offer?.tags.priceFromEur?.value ?? Number.MAX_SAFE_INTEGER;
  for (const offer of tours) {
    const r: MatchResult = { ...matchTagsWith({ ...base, ...offer.tags }, filters, kind, activity && filters.activity ? "activity" : undefined), offer };
    if (
      !best ||
      rank(r) > rank(best) ||
      (rank(r) === rank(best) && (r.notStated.length < best.notStated.length || (r.notStated.length === best.notStated.length && price(r) < price(best))))
    ) {
      best = r;
    }
  }
  return best!;
}

/** The tags of one business for a tool answer: each value with its sentence, its page and the time it was read. */
export function tagsView(doorId: string) {
  const known = tagsFor(doorId);
  if (!known || Object.keys(known.tags).length === 0) return undefined;
  const out: Record<string, { value: unknown; evidence: string; source: string; readAt: string }> = {};
  for (const [k, t] of Object.entries(known.tags)) {
    if (k === "priceFromEur") continue;
    out[k] = { value: k === "priceBand" ? `${t.value} (from ${known.tags.priceFromEur?.value} EUR)` : t.value, evidence: t.evidence, source: t.sourceUrl, readAt: t.readAt };
  }
  return out;
}

export const hasFilters = (f: TagFilters) => (Object.keys(f) as Key[]).some((k) => f[k] !== undefined && f[k] !== false);
