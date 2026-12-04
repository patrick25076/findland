import bokun from "../../data/availability/rovaniemi.bokun.json";
import fareharbor from "../../data/availability/rovaniemi.fareharbor.json";
import johku from "../../data/availability/rovaniemi.johku.json";
import aliases from "../../data/availability/rovaniemi.aliases.json";

// Which booking system an operator uses and what it sells there. Built by scripts/availability/build-bokun.mjs
// from the operator's own widget. When engine1's data/towns/rovaniemi.engines.json lands, it joins here.
export type Product = { id: number; title: string; fromPrice: number | null; duration: string | null; path?: string };
type Base = { doorId: string; name: string; site: string; channelSeenOn: string; products: Product[] };
export type BokunOperator = Base & { system: "bokun"; channel: string; vendorId: number; vendorName?: string };
export type FareharborOperator = Base & { system: "fareharbor"; shortname: string };
export type JohkuOperator = Base & { system: "johku"; shop: string; origin: string };
// Operator, operatorFor and allOperators keep their first shape (Bokun and FareHarbor): other folders read them.
// Systems added later are reached through AnyOperator, liveOperatorFor and allLiveOperators.
export type Operator = BokunOperator | FareharborOperator;
export type AnyOperator = Operator | JohkuOperator;

// Some operators also run tours in other resorts. This town's list leaves those out.
const OTHER_TOWN = /(?<!\p{L})(levi|ylläs|yllas|saariselkä|saariselka|pyhä|pyha|luosto|ruka|kuusamo|helsinki|inari|kemi|ivalo|kittilä|tromsø|tromso|kiruna|abisko|narvik|norway|sweden)(?!\p{L})/iu;
// The Johku reader knows things sold by the hour. Nights in a villa or an igloo are sold another way.
const STAY = /villa|lodge|book your stay|igloo|cabin|accommodation|taxi|transfer/i;

const inTown = <T extends AnyOperator>(all: Record<string, T>, keep: (p: Product) => boolean = () => true): Record<string, T> =>
  Object.fromEntries(Object.entries(all).map(([id, op]) => [id, { ...op, products: op.products.filter((p) => !OTHER_TOWN.test(p.title) && keep(p)) }]));

// A business found with both systems is read through Bokun.
const OPERATORS: Record<string, Operator> = inTown({
  ...(fareharbor as unknown as { operators: Record<string, Operator> }).operators,
  ...(bokun as unknown as { operators: Record<string, Operator> }).operators,
});
const JOHKU: Record<string, JohkuOperator> = inTown((johku as unknown as { operators: Record<string, JohkuOperator> }).operators, (p) => !STAY.test(p.title));

// One business often has two doors in the town file (its website, its place on the map). The second one points
// to the first: scripts/availability/build-aliases.py.
const ALIAS = (aliases as unknown as { aliases: Record<string, { to: string; name?: string }> }).aliases;
// The answer keeps the name of the door that was asked about.
const named = <T extends { name: string }>(doorId: string, op: T | undefined): T | null => {
  if (!op) return null;
  const name = ALIAS[doorId]?.name;
  return name ? { ...op, name } : op;
};
const sameBusiness = (doorId: string) => ALIAS[doorId]?.to ?? doorId;

export const operatorFor = (doorId: string): Operator | null => named(doorId, OPERATORS[sameBusiness(doorId)]);
export const allOperators = (): Operator[] => Object.values(OPERATORS);
export const liveOperatorFor = (doorId: string): AnyOperator | null =>
  named<AnyOperator>(doorId, OPERATORS[sameBusiness(doorId)] ?? JOHKU[sameBusiness(doorId)]);
export const allLiveOperators = (): AnyOperator[] => [...Object.values(OPERATORS), ...Object.values(JOHKU)];

const words = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2);
const same = (a: string, b: string) => a === b || (a.length > 4 && b.length > 4 && (a.startsWith(b) || b.startsWith(a) || a.slice(0, 5) === b.slice(0, 5)));
const SUMMER = /summer|autumn|midnight sun|canoe|kayak|sup\b|berr|mushroom|fatbike|quad/i;
const NOT_A_TOUR = /rental|clothing|gift ?card|transfer|workshop/i;

/**
 * The tour that best fits the traveller's words. Null when no word of the offer is in any title:
 * we then ask which tour, we never pick one for them.
 */
export function pickProduct(op: AnyOperator, offer: string | undefined, date: string): Product | null {
  const asked = words(offer ?? "");
  if (asked.length === 0) return null;
  const month = Number(date.slice(5, 7));
  const winter = month >= 11 || month <= 4;
  let best: { p: Product; score: number } | null = null;
  for (const p of op.products) {
    const title = words(p.title);
    const hits = asked.filter((w) => title.some((t) => same(t, w))).length;
    if (hits === 0) continue;
    // Share of the asked words found, then of the title covered, so "husky safari" prefers the plain husky safari.
    let score = hits / asked.length + (hits / Math.max(title.length, 1)) * 0.5;
    if (p.title.trim().toLowerCase() === (offer ?? "").trim().toLowerCase()) score += 2;
    if (winter && SUMMER.test(p.title) && !SUMMER.test(offer ?? "")) score -= 0.6;
    if (NOT_A_TOUR.test(p.title) && !NOT_A_TOUR.test(offer ?? "")) score -= 0.4;
    if (/private/i.test(p.title) && !/private/i.test(offer ?? "")) score -= 0.2;
    if (!best || score > best.score) best = { p, score };
  }
  return best && best.score > 0.3 ? best.p : null;
}

export function offerList(op: AnyOperator, date: string) {
  const month = Number(date.slice(5, 7));
  const winter = month >= 11 || month <= 4;
  // The four things most travellers ask for come first.
  const TOP = /husky|reindeer|northern lights|aurora|snowmobile/i;
  return op.products
    .filter((p) => !(winter && SUMMER.test(p.title)))
    .sort((a, b) => Number(TOP.test(b.title) && !NOT_A_TOUR.test(b.title)) - Number(TOP.test(a.title) && !NOT_A_TOUR.test(a.title)))
    .slice(0, 40)
    .map((p) => ({ name: p.title, fromPrice: p.fromPrice ?? undefined, duration: p.duration ?? undefined }));
}
