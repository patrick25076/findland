import { z } from "zod";
import type { CompareRow, CompareValue } from "@/contracts/compare";
import { COMPARE_KINDS, COMPARE_TOWN, kindFor } from "@/compare/kinds";
import { readTable } from "@/compare/table-store";
import { realOnlyNow } from "@/recommend/real-only";
import { compareFilter, CompareFilterShape } from "@/tags/compare-filter";

export const CompareInput = z.object({
  kind: z.string().min(1).describe('Kind of offer: "husky safari", "northern lights tour", "reindeer farm" or "sauna"'),
  town: z.string().optional().describe("Town in Finland. Only Rovaniemi has tables today"),
  // kn1: optional filters. Each row is one tour and is checked by that tour's own page.
  ...CompareFilterShape,
});

export const COMPARE_NOTE =
  "Each value was read from the page next to it by Keenable SELECT. Extraction does not fact-check its sources: a page can be out of date or wrong. Show the source link with every value.";

// Asked per row that is one of our doors. `full` is the same check request_booking makes (it reads the wallet,
// which can take half a second). The answer waits for it only briefly: after that it uses the last full
// answer for that door, or `quick` (the door is claimed).
export type CanBook = { full: (doorId: string) => Promise<boolean>; quick: (doorId: string) => Promise<boolean> };
const CAN_BOOK_MS = 300;
const lastFull = new Map<string, boolean>();

const cell = (v?: CompareValue) => (v ? { value: v.value, source: v.source } : undefined);

function median(xs: number[]): number | undefined {
  if (!xs.length) return undefined;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round(((s[m - 1] + s[m]) / 2) * 100) / 100;
}

async function bookable(rows: CompareRow[], canBook?: CanBook): Promise<Map<string, boolean>> {
  const out = new Map<string, boolean>();
  if (!canBook) return out;
  const ids = rows.flatMap((r) => (r.doorId ? [r.doorId] : []));
  const late = new Promise<void>((r) => setTimeout(r, CAN_BOOK_MS));
  await Promise.all(
    ids.map(async (id) => {
      const quick = canBook.quick(id).catch(() => false);
      const full = canBook
        .full(id)
        .then((ok) => (lastFull.set(id, ok), ok))
        .catch(() => undefined);
      // A door that is not claimed is settled by the quick check alone.
      if (!(await quick)) return out.set(id, false);
      const got = await Promise.race([full, late]);
      out.set(id, got ?? lastFull.get(id) ?? true);
    }),
  );
  return out;
}

// A price read on a page whose address names another kind of tour (a husky price page for a northern lights tour)
// may not be this tour's price: it stays on the row with a note, and is left out of the cheapest and the median.
const PAGE_KIND: Record<string, RegExp> = {
  "husky safari": /husk|sled[- ]?dog|dog[- ]?sled/i,
  "northern lights tour": /aurora|northern[- ]?lights|revontul/i,
  "reindeer farm": /reindeer|poro/i,
  sauna: /sauna/i,
  other: /snowmobil|transfer|airport|ice[- ]?fishing|ski/i,
};
function priceFromOtherTour(kind: string, url: string | undefined): boolean {
  let path = "";
  try {
    path = url ? new URL(url).pathname : "";
  } catch {
    return false;
  }
  if (!path || path === "/" || PAGE_KIND[kind]?.test(path)) return false;
  return Object.entries(PAGE_KIND).some(([k, re]) => k !== kind && re.test(path));
}

export async function compareOffers(input: z.infer<typeof CompareInput>, canBook?: CanBook) {
  const kind = kindFor(input.kind);
  const kinds = COMPARE_KINDS.map((k) => k.kind);
  if (!kind) return { error: `No compare table for "${input.kind}". Tables exist for: ${kinds.join(", ")}.`, kinds };
  const town = input.town?.trim() || COMPARE_TOWN;
  if (town.toLowerCase() !== COMPARE_TOWN.toLowerCase()) {
    return { error: `Compare tables exist only for ${COMPARE_TOWN} today.`, kinds };
  }
  const table = await readTable(COMPARE_TOWN, kind.kind);
  if (!table) return { error: `The table for ${kind.plural} in ${COMPARE_TOWN} is not built yet. Use find_businesses.`, kinds };

  // rank1: the team's demo businesses are left out unless stage calls are on.
  const tableRows = await realOnlyNow(table.rows, (r) => r.doorId);
  const can = await bookable(tableRows, canBook);
  const otherTour = (r: (typeof tableRows)[number]) => priceFromOtherTour(kind.kind, r.price?.source ?? r.offer.source);
  const priced = tableRows.filter((r) => r.priceAdultEur !== undefined && !otherTour(r));
  const prices = priced.map((r) => r.priceAdultEur!);
  const cheapest = priced[0];
  const rows = tableRows.map((r) => ({
    business: r.business,
    doorId: r.doorId,
    canBook: r.doorId ? (can.get(r.doorId) ?? false) : false,
    website: r.website,
    offer: r.offer.value,
    priceAdultEur: r.priceAdultEur,
    priceSource: r.price?.source ?? r.offer.source,
    priceQuote: r.price?.quote,
    priceCheck: otherTour(r) ? "This price was read on a page about another kind of tour. Confirm it on their own site before you rely on it." : undefined,
    duration: cell(r.duration),
    groupSize: cell(r.groupSize),
    included: cell(r.included),
    howToBook: cell(r.howToBook),
    offersRead: r.offersRead,
  }));
  // kn1: every row carries the tags of its own tour, and the optional filters are answered by them.
  const filtered = compareFilter(input).apply(rows);
  return {
    kind: kind.kind,
    town: table.town,
    businesses: rows.length,
    withPrice: priced.length,
    medianPriceAdultEur: median(prices),
    priceRangeAdultEur: prices.length ? { min: Math.min(...prices), max: Math.max(...prices) } : undefined,
    cheapest: cheapest
      ? {
          business: cheapest.business,
          offer: cheapest.offer.value,
          priceAdultEur: cheapest.priceAdultEur,
          source: cheapest.price?.source ?? cheapest.offer.source,
        }
      : undefined,
    bookableThroughUs: rows
      .filter((r) => r.canBook)
      .map((r) => ({ business: r.business, doorId: r.doorId, offer: r.offer, priceAdultEur: r.priceAdultEur })),
    builtAt: table.builtAt,
    ageMinutes: Math.round((Date.now() - Date.parse(table.builtAt)) / 60_000),
    buildSeconds: table.buildSeconds,
    resultSetId: table.resultSetId,
    note: COMPARE_NOTE,
    ...filtered.report,
    rows: filtered.rows,
  };
}

export type CompareAnswer = Awaited<ReturnType<typeof compareOffers>>;
