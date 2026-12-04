import { hasFilters, matchTags, TagFilters, TagFilterShape } from "@/tags/filter";
import { offerFor, offerView } from "@/tags/offers";
import type { Tags } from "@/tags/tags";

// compare_offers: each row is one tour, so the filters are answered by that tour's own tags. The row's own
// price (read by the table build, with its source) is the price that counts.

export const CompareFilterShape = {
  maxPriceEur: TagFilterShape.maxPriceEur,
  childAge: TagFilterShape.childAge,
  pickupIncluded: TagFilterShape.pickupIncluded,
  maxDurationHours: TagFilterShape.maxDurationHours,
  groupSize: TagFilterShape.groupSize,
  season: TagFilterShape.season,
  setting: TagFilterShape.setting,
};

type Row = { doorId?: string; offer: string; priceAdultEur?: number; priceSource?: string; priceQuote?: string };

export function compareFilter(input: TagFilters) {
  const filters = TagFilters.parse(Object.fromEntries(Object.entries(input).filter(([k, v]) => k in CompareFilterShape && v !== undefined)));
  const on = hasFilters(filters);
  return {
    /** Every row gets the tags of its tour. With filters on, rows that state otherwise are left out and matches come first. */
    apply<T extends Row>(rows: T[]) {
      let leftOut = 0;
      const out = rows.flatMap((row) => {
        const offer = row.doorId ? offerFor(row.doorId, row.offer) : undefined;
        const tourTags = offer ? offerView(offer) : undefined;
        if (!on) return [{ ...row, tourTags, order: 0 }];
        const tags: Tags = { ...(offer?.tags ?? {}) };
        if (row.priceAdultEur !== undefined) {
          tags.priceFromEur = { value: row.priceAdultEur, evidence: row.priceQuote ?? "", sourceUrl: row.priceSource ?? "", readAt: "" };
        }
        const m = matchTags(tags, filters);
        if (m.match === "no") {
          leftOut++;
          return [];
        }
        return [{ ...row, tourTags, matchesFilters: m.match, notStatedOnItsPage: m.match === "yes" ? undefined : m.notStated, order: m.match === "yes" ? 1 : 0 }];
      });
      const shown = out.sort((a, b) => b.order - a.order).map(({ order: _order, ...row }) => row);
      return {
        rows: shown,
        report: on
          ? {
              filtersApplied: filters,
              filterNote:
                `Each row is one tour and is checked by its own page. ${leftOut} tours were left out because their page states otherwise. ` +
                `${shown.filter((r) => "matchesFilters" in r && r.matchesFilters === "not stated").length} are listed after the matches because their page does not say: present those as unknown. ` +
                "The median, the range and the cheapest are for the whole table, not for the filtered rows.",
            }
          : {},
      };
    },
  };
}
