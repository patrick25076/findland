import file from "../../data/towns/rovaniemi.engines.json";
import { LAPLAND_ENGINES } from "@/lapland/files";

// Which booking system a business's own website uses and where a guest books. Read from the site's page
// source by `scripts/engines/scan.ts` (task engine1). Every row keeps the piece of source it rests on.
type Row = {
  engine: string;
  engineName: string;
  bookUrl?: string;
  ids?: Record<string, string | string[]>;
  evidence?: string;
  sourceUrl: string;
  readAt: string;
  pagesRead: string[];
  note?: string;
};

const rows = Object.assign({}, file.doors, ...LAPLAND_ENGINES.map((f) => f.doors)) as unknown as Record<string, Row>;
const NOT_A_SYSTEM = new Set(["unknown", "unreadable"]);
const safeUrl = (u?: string) => (u && /^(https:\/\/|http:\/\/|mailto:|tel:)/i.test(u) ? u : undefined);

export type EngineView = {
  // The system's name in plain words, e.g. "Bokun", "Johku", "enquiry form". Missing when none was seen.
  bookingEngine?: string;
  // The exact address where a guest books: a booking page, a shop, a form page, or mailto: / tel:.
  bookUrl?: string;
  bookingEngineDetail?: {
    system: string;
    // What the page shows of the widget: a Bokun channel and activity ids, a FareHarbor shortname, a Johku shop.
    ids?: Record<string, string | string[]>;
    evidence?: string;
    source: string;
    readAt: string;
    pagesRead: number;
    // Said when the answer is thin: say it to the user, do not guess past it.
    note?: string;
  };
};

export function engineView(doorId: string): EngineView {
  const r = rows[doorId];
  if (!r) return {};
  const known = !NOT_A_SYSTEM.has(r.engine);
  return {
    bookingEngine: known ? r.engineName : undefined,
    bookUrl: known ? safeUrl(r.bookUrl) : undefined,
    bookingEngineDetail: {
      system: r.engine,
      // The file keeps every id seen. An answer carries the first 12.
      ids: r.ids && Object.fromEntries(Object.entries(r.ids).map(([k, v]) => [k, Array.isArray(v) ? v.slice(0, 12) : v])),
      evidence: r.evidence,
      source: r.sourceUrl,
      readAt: r.readAt,
      pagesRead: r.pagesRead.length,
      note: r.note,
    },
  };
}
