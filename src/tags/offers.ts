import file from "../../data/towns/rovaniemi.offer-tags.json";
import { OFFER_FIELDS, sameOffer, type OfferTags, type OfferTagsFile } from "@/tags/offer-tags";
import type { Activity, Tags } from "@/tags/tags";

// Reads data/towns/rovaniemi.offer-tags.json: the tags of each single tour.

const offerFile = file as unknown as OfferTagsFile;

export const offerTagsBuiltAt = offerFile.builtAt;
export const offerTagCounts = offerFile.counts;
export const doorsWithOfferTags = () => Object.keys(offerFile.offers);

/** Every tour of one business that has at least one tag. */
export const offersOf = (doorId: string): OfferTags[] => offerFile.offers[doorId] ?? [];

/** The tour of this business with this name, when we hold tags for it. */
export function offerFor(doorId: string, title: string): OfferTags | undefined {
  let best: OfferTags | undefined;
  let bestScore = 0.6;
  for (const o of offersOf(doorId)) {
    const s = o.title === title ? 2 : sameOffer(o.title, title);
    if (s > bestScore) {
      best = o;
      bestScore = s;
    }
  }
  return best;
}

/** The tours of a business that are the activity asked for. With no activity, all of them. */
export function relevantOffers(doorId: string, activity?: Activity): OfferTags[] {
  const all = offersOf(doorId);
  return activity ? all.filter((o) => o.activities.includes(activity)) : all;
}

/** A business's tags with the fields that belong to a single tour taken out. */
export function withoutOfferFields(tags: Tags): Tags {
  const out: Tags = { ...tags };
  for (const k of OFFER_FIELDS) delete out[k];
  delete out.priceBand;
  return out;
}

/**
 * The tags to judge one tour by: the tour's own fields on top of the business's. For src/recommend.
 * fromOffer names the fields that come from the tour itself. The rest is the business level fallback.
 */
export function tagsForOffer(doorId: string, title: string, business: Tags): { tags: Tags; fromOffer: string[]; pageUrl?: string } {
  const offer = offerFor(doorId, title);
  if (!offer) return { tags: business, fromOffer: [] };
  return { tags: { ...business, ...offer.tags }, fromOffer: Object.keys(offer.tags), pageUrl: offer.pageUrl };
}

/** One tour's tags for a tool answer: each value with its sentence, its page and the time it was read. */
export function offerView(o: OfferTags) {
  const tags: Record<string, { value: unknown; evidence: string; source: string; readAt: string }> = {};
  for (const [k, t] of Object.entries(o.tags)) {
    const key = k === "priceFromEur" ? (t.lowest ? "lowestPriceEur" : "pricePerAdultEur") : k;
    const value = k === "duration" ? (t.value as { minHours: number }).minHours : t.value;
    tags[k === "duration" ? "durationHours" : key] = { value, evidence: t.evidence, source: t.sourceUrl, readAt: t.readAt };
  }
  return { title: o.title, page: o.pageUrl, tags };
}
