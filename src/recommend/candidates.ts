import { catalogue } from "@/atlas/plan";
import { allOperators } from "@/availability/operators";
import { isOurs } from "@/outreach/mode";
import { allPriceOffers } from "@/prices/outlook";
import type { Candidate, Context, Sourced } from "@/recommend/score";
import { travellersSay as intelSays } from "@/recommend/travellers-say";
import { tagsFor } from "@/tags/filter";
import { tagsForOffer } from "@/tags/offers";
import type { Tag } from "@/tags/tags";

// Every tour we can recommend, with the facts the score reads. Built from data other parts of Findland
// already hold: the tour list of plan_weekend (operators' own booking systems and price pages), kn1's
// tags per business and price1's price history. The team's demo businesses are never in it.

const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");
const src = <T>(t?: Tag<T>): Sourced<T> | undefined => (t ? { value: t.value, sourceUrl: t.sourceUrl, readAt: t.readAt, evidence: t.evidence } : undefined);

/** What travellers say about one business. The default reads intel1's file. */
export type TravellersSay = (doorId: string) => Candidate["travellersSay"];

export function loadCandidates(today: string, travellersSay: TravellersSay | undefined = intelSays): Candidate[] {
  // One operator can sit behind several listings (a hotel's bar, restaurant and reception all sell its tours).
  const keyOf = new Map<string, { key: string; label: string }>();
  for (const op of allOperators()) {
    const key = op.system === "bokun" ? `bokun:${op.vendorId}` : `fareharbor:${op.shortname}`;
    keyOf.set(op.doorId, { key, label: op.system === "bokun" ? (op.vendorName ?? "").trim() : op.shortname });
  }
  const readings = new Map<string, number>();
  for (const o of allPriceOffers()) if (o.doorId) readings.set(`${o.doorId}|${o.kind}`, Math.max(readings.get(`${o.doorId}|${o.kind}`) ?? 0, o.points.length));

  const seen = new Map<string, Candidate>();
  // Not something to recommend on its own: add-ons, copies of a tour made for a reseller or a test, other language copies.
  const NOT_A_PICK = /upgrade|add[- ]?on|\btesting\b|\btest\b|viator|getyourguide|\bgyg\b|\bOTA\b|\bTO\/TA\b|^pack_|^TO\s*[–-]|for combo|\bb2b\b|\bagent|\((fi|fr|de|es|it|cn|zh)\)|voucher|deposit|supplement|extra night|protection|insurance|damage|waiver|photo package|gift ?card/i;
  for (const t of catalogue(today)) {
    if (isOurs({ id: t.doorId }) || NOT_A_PICK.test(t.title)) continue;
    const op = keyOf.get(t.doorId);
    const operatorKey = op?.key ?? t.doorId;
    // kn1: the tour's own tags (minimum age, pickup, season, group size, setting) come first. A field the
    // tour's page does not state falls back to the business level tag.
    const tags = tagsForOffer(t.doorId, t.title, tagsFor(t.doorId)?.tags ?? {}).tags;
    const c: Candidate = {
      id: `${operatorKey}|${t.title}`,
      operatorKey,
      doorId: t.doorId,
      business: t.business,
      title: t.title,
      kind: t.kind,
      priceEur: t.priceEur,
      priceBasis: t.priceBasis,
      durationMinutes: t.durationMinutes,
      live: t.live,
      sourceUrl: t.sourceUrl,
      readAt: t.readAt,
      facts: {
        minimumAge: src(tags.minimumAge),
        smallChildren: src(tags.smallChildren),
        season: src(tags.season),
        groupSizeMax: src(tags.groupSizeMax),
        needsCar: src(tags.needsCar),
        setting: src(tags.setting),
        hotelPickup: src(tags.hotelPickup),
        languages: src(tags.languages),
      },
      travellersSay: travellersSay?.(t.doorId),
      priceReadings: readings.get(`${t.doorId}|${t.kind === "aurora" ? "northern lights" : t.kind}`),
    };
    for (const k of Object.keys(c.facts) as (keyof Candidate["facts"])[]) if (c.facts[k] === undefined) delete c.facts[k];
    // The same tour sold through several listings of one operator is one candidate: the listing whose name is the operator's stays.
    const had = seen.get(c.id);
    const named = (x: Candidate) => Boolean(op?.label && plain(x.business).includes(plain(op.label).slice(0, 12)));
    if (!had || (!named(had) && named(c))) seen.set(c.id, c);
  }
  // A price under a quarter of the middle price of its kind is an extra or a ticket, not the tour itself: left out.
  const all = [...seen.values()];
  const mid: Record<string, number> = {};
  for (const kind of new Set(all.map((c) => c.kind))) {
    const prices = all.filter((c) => c.kind === kind && c.priceEur !== null).map((c) => c.priceEur!).sort((a, b) => a - b);
    if (prices.length >= 5) mid[kind] = prices[Math.floor(prices.length / 2)];
  }
  return all.filter((c) => c.priceEur === null || mid[c.kind] === undefined || c.priceEur >= mid[c.kind] * 0.25);
}

export function contextFor(all: Candidate[], today: string, date?: string): Context {
  const pricesByKind: Record<string, number[]> = {};
  for (const c of all) if (c.priceEur !== null) (pricesByKind[c.kind] ??= []).push(c.priceEur);
  for (const k of Object.keys(pricesByKind)) pricesByKind[k].sort((a, b) => a - b);
  return { today, date, pricesByKind };
}
