import type { Activity, Tags } from "@/tags/tags";

// Tags for one tour (offer) of a business. Built by scripts/keenable/classify-offers.mts into
// data/towns/rovaniemi.offer-tags.json. Same rule as the business tags: every value carries its sentence,
// its page and the time read, and a missing field is unknown.

/** The fields that belong to one tour. priceFromEur is the price for one adult of this tour. */
export const OFFER_FIELDS = ["priceFromEur", "duration", "minimumAge", "setting", "hotelPickup", "season", "groupSizeMax"] as const;
export type OfferField = (typeof OFFER_FIELDS)[number];

export type OfferTags = {
  title: string;
  activities: Activity[];
  pageUrl?: string;
  tags: Pick<Tags, OfferField>;
};

export type OfferTagsFile = {
  town: string;
  builtAt: string;
  how: string;
  counts: Record<string, unknown> & { offersWithTags: number; factsSourced: number; pagesRead: number };
  offers: Record<string, OfferTags[]>;
};

const STOP = new Set(["the", "and", "with", "for", "from", "tour", "tours", "safari", "safaris", "experience", "rovaniemi", "lapland", "our", "your", "a", "an", "of", "in", "to", "at", "on", "by"]);

/** The words that tell one tour from another, lower case, without filler. */
export function titleWords(title: string): string[] {
  return [...new Set(title.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !STOP.has(w)))];
}

/** 0 to 1: how much two tour names are the same tour. The share of the shorter name's words found in the other. */
export function sameOffer(a: string, b: string): number {
  const x = titleWords(a);
  const y = new Set(titleWords(b));
  if (!x.length || !y.size) return 0;
  const hit = x.filter((w) => y.has(w)).length;
  return hit / Math.min(x.length, y.size);
}

const TITLE_ACTIVITY: [RegExp, Activity][] = [
  [/husk|sled ?dog|dog ?sled|mushing/i, "husky"],
  [/reindeer|poro/i, "reindeer"],
  [/snowmobil|moottorikelk/i, "snowmobile"],
  [/aurora|northern light|revontul/i, "northern lights"],
  [/ice ?fishing|pilk/i, "ice fishing"],
  [/snowshoe|hiking|\bhike\b/i, "snowshoe or hiking"],
  [/\bsauna/i, "sauna"],
  [/ice floating|arctic floating|floating|ice swimming/i, "ice swimming or floating"],
  [/santa|joulupuk/i, "santa"],
  [/horse|ratsast/i, "horse riding"],
];

/** What a tour is, read from its own name. A combined tour has two. */
export function activitiesOfTitle(title: string): Activity[] {
  return TITLE_ACTIVITY.filter(([re]) => re.test(title)).map(([, a]) => a);
}
