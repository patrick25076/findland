import { findOutdoor } from "@/outdoor/outdoor";
import { filtersFromQuery, hasFilters, idsMatching, matchAll, TagFilters, tagsBuiltAt } from "@/tags/filter";
import { offerView } from "@/tags/offers";

export { TagFilterShape } from "@/tags/filter";

// The part of find_businesses that reads the tags. Filters come from two places: the fields the assistant
// set, and the guest's own words ("free", "restaurant", "indoor"). The assistant's fields win.
//
// Two filters are strict, because showing a "maybe" would be wrong: what kind of place it is, and free.
// For the others a business whose pages do not say stays in the list, after the ones that do, and is marked.

type Found = { door: { id: string } };

export function filteredFind(input: { query: string } & TagFilters) {
  const { query, ...rest } = input;
  const set = TagFilters.parse(Object.fromEntries(Object.entries(rest).filter(([k]) => k in TagFilters.shape)));
  const { strictPlace, ...fromWords } = filtersFromQuery(query);
  const filters: TagFilters = { ...fromWords, ...Object.fromEntries(Object.entries(set).filter(([, v]) => v !== undefined)) };
  const on = hasFilters(filters);
  // Strict: an activity the assistant set, a kind of place the guest named, or free. An activity read from the
  // guest's words is soft, so a business we have no tags for (the team's demo farm) is never dropped by it.
  const strict = Boolean(set.activity || (strictPlace && !set.activity) || filters.freeOnly);
  // A soft activity only removes a business that does something else. It never marks one as "not stated",
  // and a search with nothing but a soft activity ("husky safari") gets no filter text at all.
  const soft = Boolean(filters.activity && !strict && !set.activity);
  const marked: TagFilters = soft ? { ...filters, activity: undefined } : filters;
  const mark = hasFilters(marked);
  const cache = new Map<string, ReturnType<typeof matchAll>>();
  const priceOf = (id: string) => match(id).offer?.tags.priceFromEur?.value;
  const match = (id: string) => {
    let m = cache.get(id);
    if (!m) {
      const full = matchAll(id, filters);
      cache.set(id, (m = full.match === "no" || !soft ? full : matchAll(id, marked, undefined, filters.activity)));
    }
    return m;
  };
  let leftOut = 0;
  let notStated = 0;

  return {
    filters,
    /** Businesses whose pages state a match come into the list even when the words alone would miss them. */
    include: on ? new Set(idsMatching(filters)) : undefined,
    keep<T extends Found>(found: T[]): T[] {
      if (!on) return found;
      const kept = found.filter((f) => {
        const m = match(f.door.id).match;
        if (m === "yes") return true;
        if (m === "not stated") notStated++;
        else leftOut++;
        return m === "not stated" && !strict;
      });
      if (strict) leftOut += notStated;
      return kept;
    },
    order: (id: string) => (mark && match(id).match === "yes" ? (match(id).offer ? 2 : 1) : 0),
    /** Price of the tour that matched, for the cheapest first order among equal matches. */
    priceOf,
    view(id: string) {
      if (!mark) return {};
      const m = match(id);
      // The one tour of this business the filters were answered by, with its own price, duration, age, pickup.
      const matchingOffer = m.offer ? offerView(m.offer) : undefined;
      return m.match === "yes"
        ? { matchesFilters: "yes" as const, matchingOffer }
        : {
            matchesFilters: "not stated" as const,
            notStatedOnItsPages: m.notStated,
            matchingOffer,
            filterNote: "Its pages do not say. Do not present it as a match: say it is unknown, or check with ask_business.",
          };
    },
    async report(shown: number, town?: string) {
      if (!mark) return {};
      const out: Record<string, unknown> = {
        filtersApplied: filters,
        filtersReadFromTheQuery: Object.keys(fromWords).length ? fromWords : undefined,
        filterNote:
          `Filters are answered from the businesses' own pages, read on ${tagsBuiltAt.slice(0, 10)}. Price, duration, age, pickup, season and group size are answered ` +
          "by one tour of the business (matchingOffer), not by the business as a whole. A business passes only when the page states it. " +
          "lowestPriceEur is the lowest price in the operator's booking system and can be a child's price: it is not the adult price. " +
          `${leftOut} businesses were left out${strict ? "" : `, ${notStated} more are listed after the matches because their pages do not say`}.` +
          (shown === 0 ? " Nothing we hold states a match. Say so plainly and do not offer other businesses as if they matched." : ""),
      };
      // Free and outdoors is mostly public places, not businesses: the answer carries them so the guest is not sent to a paid tour.
      if (filters.freeOnly && filters.setting !== "indoor") {
        const outdoor = await findOutdoor(town?.split(",")[0].trim() || "Rovaniemi", query, 5).catch(() => null);
        if (outdoor?.places.length) {
          out.freePublicPlaces = {
            note: "Public outdoor places from Lipas, the national register. Free to use, not businesses, nothing to book. More with find_outdoor_places.",
            source: outdoor.source,
            places: outdoor.places.map((p) => ({ name: p.name, type: p.type, kmFromCentre: p.kmFromCentre, website: p.website, sourceUrl: p.sourceUrl, readAt: p.readAt })),
          };
        }
      }
      return out;
    },
  };
}
