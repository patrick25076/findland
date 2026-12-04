import { allOperators } from "@/availability/operators";
import { rotationSeed } from "@/recommend/caller";
import { contextFor, loadCandidates } from "@/recommend/candidates";
import { CLOSE_NOTE, HOW_SCORED, rank } from "@/recommend/rotate";
import { tradeOff, whyLines, type Candidate, type Sourced } from "@/recommend/score";
import { travellersSay } from "@/recommend/travellers-say";
import { isIsoDay, partySize, type Traveller } from "@/recommend/traveller";
import { tagsFor } from "@/tags/filter";
import type { Tag } from "@/tags/tags";

// The traveller argument on the tools that list businesses (find_businesses, compare_offers) and on plan_weekend.
// The same score as recommend, on whole businesses instead of single tours. Without a traveller nothing changes.

const KIND_OF_ACTIVITY: Record<string, string> = { "northern lights": "aurora", "snowshoe or hiking": "snowshoe", "ice swimming or floating": "ice floating" };
const src = <T>(t?: Tag<T>): Sourced<T> | undefined => (t ? { value: t.value, sourceUrl: t.sourceUrl, readAt: t.readAt, evidence: t.evidence } : undefined);
const finnishDay = (ms: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Helsinki" }).format(new Date(ms));

let operatorKeys: Map<string, string> | undefined;
function operatorKeyOf(doorId: string): string {
  operatorKeys ??= new Map(allOperators().map((op) => [op.doorId, op.system === "bokun" ? `bokun:${op.vendorId}` : `fareharbor:${op.shortname}`]));
  return operatorKeys.get(doorId) ?? doorId;
}

type Item = { doorId?: string; name?: string; business?: string; website?: string };

function doorCandidate(item: Item & { doorId: string }, o: { priceEur?: number; kind?: string }): Candidate {
  const tags = tagsFor(item.doorId)?.tags ?? {};
  const activity = tags.activity?.value[0];
  const kind = o.kind ?? (activity ? (KIND_OF_ACTIVITY[activity] ?? activity) : "other");
  const price = o.priceEur ?? tags.priceFromEur?.value;
  const facts: Candidate["facts"] = {};
  const put = <K extends keyof Candidate["facts"]>(k: K, v: Candidate["facts"][K]) => {
    if (v) facts[k] = v;
  };
  put("minimumAge", src(tags.minimumAge));
  put("smallChildren", src(tags.smallChildren));
  put("season", src(tags.season));
  put("groupSizeMax", src(tags.groupSizeMax));
  put("needsCar", src(tags.needsCar));
  put("setting", src(tags.setting));
  put("hotelPickup", src(tags.hotelPickup));
  put("languages", src(tags.languages));
  const dur = tags.duration?.value;
  const key = operatorKeyOf(item.doorId);
  return {
    id: item.doorId,
    operatorKey: key,
    doorId: item.doorId,
    business: item.name ?? item.business ?? item.doorId,
    title: item.name ?? item.business ?? item.doorId,
    kind,
    priceEur: price ?? null,
    priceBasis: "the lowest price their pages state",
    durationMinutes: dur ? Math.round(((dur.minHours + dur.maxHours) / 2) * 60) : null,
    live: key !== item.doorId,
    sourceUrl: tags.priceFromEur?.sourceUrl ?? tags.activity?.sourceUrl ?? item.website ?? "https://findland.app",
    readAt: tags.priceFromEur?.readAt ?? tags.activity?.readAt,
    facts,
    travellersSay: travellersSay(item.doorId),
  };
}

// The tour list and its middle prices change once a day at most: kept per day, so a search does not rebuild them.
let kept: { today: string; all: Candidate[] } | undefined;
function candidatesOn(today: string): Candidate[] {
  if (kept?.today !== today) kept = { today, all: loadCandidates(today) };
  return kept.all;
}

/**
 * The order of a list of businesses with no traveller: best evidence first, and results within 2% of each other
 * turn with the day and the caller. An operator's second listing follows the list. Returns the door ids in order.
 */
export function evidenceOrder(doors: (Item & { doorId: string })[], o: { now?: number; seed?: string } = {}) {
  const today = finnishDay(o.now ?? Date.now());
  const ranked = rank(doors.map((d) => doorCandidate(d, {})), undefined, contextFor(candidatesOn(today), today), { seed: o.seed ?? rotationSeed(o.now) });
  const all = [...ranked.list, ...Object.values(ranked.alsoFrom).flat(), ...ranked.out];
  return { ids: all.map((x) => x.c.doorId), quality: new Map(all.map((x) => [x.c.doorId, x.quality])), closeAtTop: ranked.closeAtTop };
}

export type ForTravellerOptions<T> = { now?: number; seed?: string; priceOf?: (item: T) => number | undefined; kind?: string; top?: number };

/**
 * Orders a list of businesses for one traveller and says why. Items with no door id keep their place at the end.
 * Returns the items best first, each with forYou, and what a stated fact ruled out.
 */
export function forTraveller<T extends Item>(items: T[], traveller: Traveller, o: ForTravellerOptions<T> = {}) {
  const today = finnishDay(o.now ?? Date.now());
  const date = isIsoDay(traveller.dates?.from) && traveller.dates.from >= today ? traveller.dates.from : undefined;
  const withId = items.filter((i): i is T & { doorId: string } => Boolean(i.doorId));
  const itemOf = new Map(withId.map((i) => [i.doorId, i]));
  const cands = withId.map((i) => doorCandidate(i, { priceEur: o.priceOf?.(i), kind: o.kind }));
  const ctx = contextFor(candidatesOn(today), today, date);
  const ranked = rank(cands, traveller, ctx, { seed: o.seed ?? rotationSeed(o.now) });
  const list = ranked.list;
  const ordered = [
    ...list.map((s, i) => ({
      ...itemOf.get(s.c.doorId)!,
      forYou: {
        score: { total: s.total, quality: s.quality, fitToYou: s.fit },
        whyThisForYou: whyLines(s),
        tradeOff: list[i + 1] ? tradeOff(s, list[i + 1]) : undefined,
        confirmFirst: s.confirmFirst.length ? s.confirmFirst : undefined,
      },
    })),
    // A second listing of an operator already above (its restaurant, its reception) follows the list, with no score.
    ...Object.values(ranked.alsoFrom).flat().map((s) => itemOf.get(s.c.doorId)!),
    ...items.filter((i) => !i.doorId),
  ];
  return {
    ordered,
    forTraveller: {
      used: traveller,
      people: partySize(traveller),
      leftOut: ranked.out.map((s) => ({ business: s.c.business, doorId: s.c.doorId, why: s.out[0].reason, sourceUrl: s.out[0].sourceUrl ?? s.c.sourceUrl, readAt: s.out[0].readAt ?? s.c.readAt })),
      closeCall: ranked.closeAtTop > 1 ? CLOSE_NOTE(ranked.closeAtTop) : undefined,
      method: HOW_SCORED,
      note: "The order follows this traveller. Each business has forYou: why it fits, with sources, and the trade off against the next one. Facts are per business, not per tour: read confirmFirst to the user when present. For one clear pick with live availability call recommend.",
    },
  };
}

/** Folds traveller into the arguments plan_weekend already has. What the caller set by hand wins. */
export function planArgsFor<A extends { people?: number; childAges?: number[]; interests?: string[]; budget?: "low" | "mid" | "high" }>(input: A & { traveller?: Traveller }): A {
  const { traveller: t, ...rest } = input;
  if (!t) return rest as unknown as A;
  const b = t.budget;
  const level = typeof b === "number" ? (b <= 100 ? "low" : b <= 220 ? "mid" : "high") : b;
  return {
    ...(rest as unknown as A),
    people: rest.people ?? (t.adults !== undefined || t.children?.length ? partySize(t) : undefined),
    childAges: rest.childAges ?? t.children,
    interests: rest.interests ?? t.interests,
    budget: rest.budget ?? level,
  };
}

const COMPARE_KIND: [RegExp, string][] = [[/husky/i, "husky"], [/northern|aurora/i, "aurora"], [/reindeer/i, "reindeer"], [/sauna/i, "sauna"]];

/** compare_offers with a traveller: the same table, rows ordered for this traveller, each with forYou. */
export function compareForTraveller<R extends Item & { priceAdultEur?: number }, O extends { kind: string; rows: R[] }>(out: O, traveller: Traveller) {
  const kind = COMPARE_KIND.find(([re]) => re.test(out.kind))?.[1];
  const r = forTraveller(out.rows, traveller, { priceOf: (row) => row.priceAdultEur, kind });
  return { ...out, forTraveller: r.forTraveller, rows: r.ordered };
}
