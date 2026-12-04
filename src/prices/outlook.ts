import { z } from "zod";
import stored from "../../data/towns/rovaniemi.prices.json";

// Price history from the operators' own pages (scripts/prices/build.mjs). The answer states what the
// stored readings show. It never forecasts, and it gives advice only when 4 or more readings stand behind it.

const PointSchema = z.object({
  date: z.string(),
  price: z.number(),
  currency: z.string(),
  sourceUrl: z.string(),
  snapshotAt: z.string(),
  live: z.boolean().optional(),
  evidence: z.string(),
  startingFrom: z.boolean().optional(),
  season: z.string().optional(),
  peakPrice: z.number().optional(),
  peakEvidence: z.string().optional(),
});

const OfferSchema = z.object({
  id: z.string(),
  doorId: z.string().optional(),
  website: z.string(),
  business: z.string(),
  product: z.string(),
  kind: z.string(),
  sourceUrl: z.string(),
  priceMeans: z.string(),
  points: z.array(PointSchema),
  dropped: z.array(z.object({ snapshotAt: z.string(), reason: z.string() })),
});

const FileSchema = z.object({ town: z.string(), builtAt: z.string(), offers: z.array(OfferSchema) });

export type PricePoint = z.infer<typeof PointSchema>;
export type PriceOffer = z.infer<typeof OfferSchema>;

const file = FileSchema.parse(stored);
export const MIN_POINTS_FOR_ADVICE = 4;

export const PriceOutlookInput = z.object({
  businessId: z.string().optional().describe("Door id from find_businesses (doorId). Give this or query"),
  query: z.string().optional().describe('The tour in plain words, e.g. "husky safari" or "Bearhill Happy Trail"'),
  date: z.string().optional().describe("The day the guest wants to go, YYYY-MM-DD. Optional"),
});

export type PriceOutlookArgs = z.infer<typeof PriceOutlookInput>;

const host = (url: string | undefined) => {
  try {
    return new URL(url ?? "").host.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
};

// Words of 3 letters or more and all numbers, in a base form: huskies = husky, snowmobiling = snowmobile, tours = tour.
const stem = (w: string) => (w.length > 4 ? w.replace(/ies$/, "y").replace(/ing$/, "e").replace(/s$/, "") : w);
const words = (s: string) => [
  ...new Set(
    s
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((w) => w.length > 2 || /^\d+$/.test(w))
      .map(stem),
  ),
];
const month = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(iso));
const eur = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(2)} €`;
const pct = (from: number, to: number) => Math.round(((to - from) / from) * 100);
const days = (a: string, b: string) => Math.abs(new Date(a).getTime() - new Date(b).getTime()) / 86_400_000;

/** Offers with stored prices for one business: by door id, or by the host of the business's website. */
export function offersForBusiness(doorId: string | undefined, website?: string): PriceOffer[] {
  const h = host(website);
  return file.offers.filter((o) => o.points.length > 0 && ((doorId && o.doorId === doorId) || (h && o.website === h)));
}

function offersForQuery(query: string): PriceOffer[] {
  const stop = new Set(["rovaniemi", "tour", "the", "and", "for", "with", "price", "safari"]);
  const all = words(query);
  const q = all.some((w) => !stop.has(w)) ? all.filter((w) => !stop.has(w)) : all;
  if (q.length === 0) return [];
  const scored = file.offers
    .filter((o) => o.points.length > 0)
    .map((o) => {
      const product = words(`${o.product} ${o.kind}`);
      const business = words(o.business);
      return {
        o,
        inProduct: q.filter((w) => product.includes(w)).length,
        hits: q.filter((w) => product.includes(w) || business.includes(w)).length,
      };
    })
    .filter((x) => x.hits * 2 > q.length);
  // A match on the tour itself wins. The operator's name alone counts only when no tour matches:
  // "reindeer farm" is not the husky safari of a farm that has reindeer in its name.
  const onTour = scored.filter((x) => x.inProduct > 0);
  const pool = onTour.length > 0 ? onTour : scored.filter((x) => x.hits === q.length);
  return pool
    .sort((a, b) => b.hits - a.hits || b.o.points.length - a.o.points.length)
    // Only the best matches: "Bearhill Call of the Wild" is one tour, "husky" is every husky tour.
    .filter((x, _, all) => x.hits === all[0].hits)
    .map((x) => x.o);
}

function view(p: PricePoint) {
  return {
    price: p.price,
    currency: p.currency,
    date: p.date,
    source: p.sourceUrl,
    readAt: p.snapshotAt,
    readHow: p.live ? "read from the page on that day" : "stored copy of the page (Keenable Time Machine)",
    evidence: p.evidence,
    seasonOnPage: p.season,
    christmasPrice: p.peakPrice,
    christmasEvidence: p.peakEvidence,
  };
}

/** One reading per calendar day: the live read wins over the stored copy of the same day. */
function readings(o: PriceOffer): PricePoint[] {
  const byDay = new Map<string, PricePoint>();
  for (const p of [...o.points].sort((a, b) => a.snapshotAt.localeCompare(b.snapshotAt))) byDay.set(p.date, p);
  return [...byDay.values()];
}

export function outlookFor(o: PriceOffer, date?: string) {
  const pts = readings(o);
  const n = pts.length;
  const now = pts[n - 1];
  const first = pts[0];
  const lowest = pts.reduce((a, b) => (b.price < a.price ? b : a));
  const highest = pts.reduce((a, b) => (b.price > a.price ? b : a));
  const changes = pts.slice(1).flatMap((p, i) =>
    p.price === pts[i].price
      ? []
      : [{ from: pts[i].price, to: p.price, percent: pct(pts[i].price, p.price), lastSeenOld: pts[i].date, firstSeenNew: p.date }],
  );
  const ups = changes.filter((c) => c.to > c.from).length;
  const downs = changes.length - ups;
  const sameSince = pts.find((_, i) => pts.slice(i).every((p) => p.price === now.price))!;

  // The reading closest to one year before the newest one, at most 75 days off: the same season last year.
  const target = new Date(new Date(now.snapshotAt).getTime() - 365 * 86_400_000).toISOString();
  // When no reading is that close, the price still counts if the readings before and after that day agree.
  const before = pts.filter((p) => p.snapshotAt <= target).at(-1);
  const after = pts.find((p) => p.snapshotAt > target && p !== now);
  const held = before && after && before.price === after.price && days(before.snapshotAt, after.snapshotAt) <= 240 ? before : undefined;
  const near =
    pts.filter((p) => p !== now && days(p.snapshotAt, target) <= 75).sort((a, b) => days(a.snapshotAt, target) - days(b.snapshotAt, target))[0] ?? held;
  const yearAgo = near
    ? { ...view(near), changeSincePercent: pct(near.price, now.price) }
    : null;

  const season = now.peakPrice
    ? {
        usualPrice: now.price,
        christmasPrice: now.peakPrice,
        christmasIsHigherByPercent: pct(now.price, now.peakPrice),
        evidence: now.peakEvidence,
        source: now.sourceUrl,
        readAt: now.snapshotAt,
      }
    : null;

  // The newest reading is old: the page stopped showing this product or its price. Then nothing is said about today.
  const stale = days(now.snapshotAt, file.builtAt) > 45;
  const facts: string[] = [];
  if (stale) {
    facts.push(
      `The newest reading is from ${month(now.date)}: ${eur(now.price)}. On ${file.builtAt.slice(0, 10)} the operator's page did not show a price for this product, so we do not know what it costs now.`,
    );
  } else {
    facts.push(
      sameSince.date === first.date
        ? `The price has been ${eur(now.price)} in all ${n} readings since ${month(first.date)}.`
        : `The price has been ${eur(now.price)} since the reading of ${month(sameSince.date)}.`,
    );
  }
  if (yearAgo && near.price !== now.price) {
    const d = pct(now.price, near.price);
    const when = near === held && after ? `in the readings of ${month(near.date)} and ${month(after.date)}, on both sides of a year ago` : `in ${month(near.date)}`;
    facts.push(`It was ${eur(near.price)} ${when}, ${Math.abs(d)} percent ${d < 0 ? "less" : "more"} than ${stale ? "the newest reading" : "now"}.`);
  } else if (yearAgo) {
    facts.push(`It was the same in ${month(near.date)}.`);
  } else {
    facts.push("We have no reading from about a year ago.");
  }
  if (season) {
    facts.push(`The operator's page lists ${eur(season.christmasPrice)} for the Christmas and New Year period, ${season.christmasIsHigherByPercent} percent more than the usual ${eur(season.usualPrice)}.`);
  }
  const md = date?.match(/^\d{4}-(\d{2})-(\d{2})/);
  const aroundChristmas = md ? (md[1] === "12" && Number(md[2]) >= 1) || (md[1] === "01" && Number(md[2]) <= 10) : false;
  if (season && aroundChristmas) {
    facts.push("Your date is around Christmas and New Year: check christmasEvidence for the exact dates the higher price applies.");
  }

  // Some pages switch from a fixed price to "starting from": the newer number is then a lower bound.
  const fromCount = pts.filter((p) => p.startingFrom).length;
  const mixed = fromCount > 0 && fromCount < n;
  if (mixed) {
    const firstFrom = pts.find((p) => p.startingFrom)!;
    facts.push(`Since the reading of ${month(firstFrom.date)} the page gives a "starting from" price, before that a fixed price. The two are not fully comparable, so we give no advice.`);
  }

  const spanMonths = Math.round(days(first.snapshotAt, now.snapshotAt) / 30.4);
  const basis = `${n} readings of the operator's own page between ${month(first.date)} and ${month(now.date)}`;
  let advice: string | null = null;
  let verdict: "no_price_reason_to_wait" | "no_clear_pattern" | "no_advice" = "no_advice";
  let confidence: "none" | "low" | "medium" = "none";
  if (stale) {
    facts.push("Without a current price we give no advice.");
  } else if (mixed) {
    // facts already say why
  } else if (n < MIN_POINTS_FOR_ADVICE) {
    facts.push(`We only have ${n} reading${n === 1 ? "" : "s"}, so we give no advice.`);
  } else {
    confidence = n >= 6 && spanMonths >= 12 ? "medium" : "low";
    if (downs === 0) {
      verdict = "no_price_reason_to_wait";
      advice =
        `${facts[0]} ${yearAgo ? facts[1] : ""} In ${basis} ` +
        (ups > 0
          ? `the price never went down and went up ${ups} time${ups === 1 ? "" : "s"}, so waiting has not paid off in the past. `
          : "the price did not change, so waiting would not have saved anything. ") +
        "If the date suits you, there is no price reason to wait. This is what happened before, not a forecast.";
    } else if (now.price === lowest.price) {
      verdict = "no_price_reason_to_wait";
      advice =
        `${facts[0]} That is the lowest price in ${basis}: it went down ${downs} time${downs === 1 ? "" : "s"} and up ${ups} time${ups === 1 ? "" : "s"}. ` +
        "The past readings give no reason to expect a lower price later. This is what happened before, not a forecast.";
    } else {
      verdict = "no_clear_pattern";
      advice =
        `In ${basis} the price went up ${ups} time${ups === 1 ? "" : "s"} and down ${downs} time${downs === 1 ? "" : "s"}. ` +
        `It is ${eur(now.price)} now and was as low as ${eur(lowest.price)} in ${month(lowest.date)}. The past shows no clear pattern, so we cannot say whether waiting helps.`;
    }
    if (spanMonths < 9) advice += ` The readings cover only ${spanMonths} months, less than one full year, so they say little about other seasons.`;
    if (season) advice += ` ${facts.find((f) => f.includes("Christmas and New Year period"))}`;
    // Name the tour first, and around Christmas say the higher price, so a one-line answer never quotes the usual
    // price for a day the operator charges more.
    const used = (date && /^\d{4}-\d{2}-\d{2}/.test(date) ? date : new Date().toISOString()).slice(0, 10);
    const [um, ud] = [Number(used.slice(5, 7)), Number(used.slice(8, 10))];
    if (season && ((um === 12 && ud >= 1) || (um === 1 && ud <= 10))) {
      advice = `Around Christmas and New Year the operator's page lists ${eur(season.christmasPrice)} ${o.priceMeans}, not the usual ${eur(season.usualPrice)} (christmasEvidence has the exact dates). ${advice}`;
    }
    advice = `${o.product} (${o.business}): ${advice}`;
    advice = advice.replace(/\s+/g, " ").trim();
  }

  return {
    business: o.business,
    doorId: o.doorId,
    product: o.product,
    priceMeans: fromCount === n && !/from/.test(o.priceMeans) ? `${o.priceMeans}, starting from` : o.priceMeans,
    source: o.sourceUrl,
    readings: n,
    firstReading: first.date,
    lastReading: now.date,
    // "now" is the newest reading. current false means it is old and today's price is not known.
    now: { ...view(now), current: !stale },
    yearAgo,
    lowest: view(lowest),
    highest: view(highest),
    changes,
    seasonOnPage: season,
    facts,
    advice,
    verdict,
    confidence,
    basis,
    limits:
      "Readings are about monthly copies of the operator's page, so a short sale between two copies is not seen. " +
      "We do not know how many places are left for any date. The page price can differ from the price in the booking calendar.",
    history: pts.map((p) => ({ date: p.date, price: p.price, christmasPrice: p.peakPrice, readAt: p.snapshotAt, source: p.sourceUrl, evidence: p.evidence })),
  };
}

export type PriceLookup = { doorId?: string; website?: string };

export async function priceOutlook(
  input: z.infer<typeof PriceOutlookInput>,
  lookup: (doorId: string) => Promise<PriceLookup | null> = async () => null,
) {
  if (!input.businessId && !input.query) return { error: "Give businessId (a door id from find_businesses) or query." };
  let offers: PriceOffer[] = [];
  if (input.businessId) {
    const door = await lookup(input.businessId).catch(() => null);
    offers = offersForBusiness(input.businessId, door?.website);
    if (input.query && offers.length > 1) {
      const wanted = new Set(offersForQuery(input.query).map((o) => o.id));
      const narrowed = offers.filter((o) => wanted.has(o.id));
      if (narrowed.length > 0) offers = narrowed;
    }
  } else if (input.query) {
    offers = offersForQuery(input.query);
  }
  const covered = [...new Set(file.offers.filter((o) => o.points.length > 0).map((o) => o.business))];
  const coverage = `Price history exists for ${file.offers.filter((o) => o.points.length > 0).length} tours of ${covered.length} operators in ${file.town}: ${covered.join(", ")}. Built ${file.builtAt.slice(0, 10)}.`;
  if (offers.length === 0) {
    return {
      count: 0,
      outlooks: [],
      note: "We have no price history for this, so we cannot say anything about book now or wait. Do not guess.",
      coverage,
    };
  }
  const shown = offers.slice(0, 5);
  return {
    count: shown.length,
    more: offers.length > shown.length ? offers.length - shown.length : undefined,
    howToRead:
      "Each outlook states what the stored readings show: say the facts with their source link and reading date. advice is null when fewer than 4 readings exist. Never present advice as a forecast.",
    outlooks: shown.map((o) => outlookFor(o, input.date)),
    coverage,
  };
}

/** The stored readings of every offer of one business, for the small price line on its page. */
export function priceLinesFor(doorId: string | undefined, website?: string) {
  return offersForBusiness(doorId, website).map((o) => ({ offer: o, points: readings(o) }));
}

export const allPriceOffers = () => file.offers;
