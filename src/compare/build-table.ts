import type { CompareRow, CompareTable, CompareValue } from "@/contracts/compare";
import type { CompareKind } from "@/compare/kinds";
import { select } from "@/compare/select-client";
import { cleanUrls } from "@/keenable/client";

// A business we already have: its pages are read first, and its rows carry the door id.
export type KnownBusiness = { doorId: string; name: string; website?: string; pages: string[] };

const MAX_FETCH = 40;
const MAX_SEARCH_PAGES = 50;
const PAGE = 8;
const SKIP_PAGE = /privacy|terms|legal|cookie|ytj\.fi|transfer|travel-trade|chatbot/i;

const host = (u: string) => {
  try {
    return new URL(u).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
};

const sq = (s: string) => `'${s.replace(/'/g, "''")}'`;

export function extractionSql(kind: CompareKind, pages: string[]): string {
  const search = `SELECT url, content
    FROM WEB_SEARCH(
      ${kind.queries.map(sq).join(",\n      ")}
    )
    WHERE content ILIKE '%rovaniemi%'
      AND regexp_matches(content, '€|EUR|euro')
    LIMIT ${MAX_SEARCH_PAGES}`;
  const from = pages.length
    ? `(
  SELECT url, content
  FROM WEB_FETCH(
    ${pages.map(sq).join(",\n    ")}
  )
  UNION ALL
  SELECT url, content
  FROM (
    ${search}
  )
)`
    : `(
    ${search}
)`;
  return `SELECT url, UNNEST(
  SEM_EXTRACT_ALL(
    content,
    ${sq(kind.scope)},
    business := 'name of the company that runs and sells it',
    offer := 'name of the offer as the page writes it',
    price_adult_eur := 'price for one adult in EUR, number only; the lowest adult price when a range is given; NULL unless stated in EUR; NULL when the page gives only a price for a whole group or a private booking',
    duration := 'total duration',
    group_size := 'largest number of guests in one group',
    included := 'what the price includes, short list',
    how_to_book := 'how a guest books it: online booking, email or phone, with the address or number when the page gives it',
    evidence := 'per_field'
  ),
  recursive := true
)
FROM ${from}`;
}

const ev = (f: string) => `list_transform(${f}_evidence[1:4], x -> substr(x, 1, 280))`;

function pageSql(resultSetId: string, offset: number, size: number): string {
  return `SELECT to_json({
  u: url,
  b: business,
  o: offer,
  p: price_adult_eur,
  d: substr(CAST(duration AS VARCHAR), 1, 120),
  g: substr(CAST(group_size AS VARCHAR), 1, 200),
  i: substr(CAST(included AS VARCHAR), 1, 300),
  h: substr(CAST(how_to_book AS VARCHAR), 1, 240),
  oe: ${ev("offer")},
  pe: ${ev("price_adult_eur")},
  de: ${ev("duration")},
  ge: ${ev("group_size")},
  ie: ${ev("included")},
  he: ${ev("how_to_book")}
})::VARCHAR AS j
FROM ${resultSetId}
WHERE offer IS NOT NULL
ORDER BY url, offer
LIMIT ${size} OFFSET ${offset}`;
}

type Raw = {
  u: string;
  b: string | null;
  o: string | null;
  p: number | string | null;
  d: string | null;
  g: string | null;
  i: string | null;
  h: string | null;
  oe: string[] | null;
  pe: string[] | null;
  de: string[] | null;
  ge: string[] | null;
  ie: string[] | null;
  he: string[] | null;
};

export function parseRows(text: string): Raw[] {
  const out: Raw[] = [];
  for (const line of text.split("\n")) {
    const t = line.trim();
    if (!t.startsWith('"{')) continue;
    try {
      out.push(JSON.parse(JSON.parse(t) as string) as Raw);
    } catch {}
  }
  return out;
}

const heading = (q: string) => /^(#|Title:)/.test(q.trim());

function quoteFor(quotes: string[] | null, must?: string): string | undefined {
  const qs = (quotes ?? []).filter((q) => q && q.trim());
  const pick = (must && qs.find((q) => q.includes(must))) || qs.find((q) => !heading(q)) || qs[0];
  return pick?.replace(/\s+/g, " ").trim().slice(0, 280);
}

function val(value: string | null, source: string, quotes: string[] | null, must?: string): CompareValue | undefined {
  const v = value?.replace(/\s+/g, " ").trim();
  if (!v || /^(null|n\/a|not stated|unknown)$/i.test(v)) return undefined;
  return { value: v, source, quote: quoteFor(quotes, must) };
}

const price = (r: Raw): number | undefined => {
  const n = typeof r.p === "number" ? r.p : Number(r.p);
  return Number.isFinite(n) && n >= 3 && n <= 3000 ? n : undefined;
};

const letters = (s: string) => s.toLowerCase().normalize("NFD").replace(/[^a-z0-9 ]/g, "");

// The page belongs to the business when a word of its name is in the page's host name.
function ownPage(business: string, url: string): boolean {
  const h = host(url).replace(/[^a-z0-9]/g, "");
  const words = letters(business).split(" ").filter((w) => w.length >= 4 && !/^(tours?|safaris?|lapland|rovaniemi|arctic|finland|husky|reindeer|sauna|farm)$/.test(w));
  const joined = letters(business).replace(/ /g, "");
  return (joined.length >= 5 && h.includes(joined)) || words.some((w) => h.includes(w));
}

export function reduce(raw: Raw[], kind: CompareKind, known: KnownBusiness[]): CompareRow[] {
  const byHost = new Map<string, KnownBusiness>();
  for (const k of known) {
    if (k.website) byHost.set(host(k.website), k);
  }
  const byPage = new Map<string, KnownBusiness>();
  for (const k of known) for (const p of k.pages) byPage.set(p.replace(/\/+$/, ""), k);

  const groups = new Map<string, { known?: KnownBusiness; name: string; rows: Raw[] }>();
  const seen = new Set<string>();
  for (const r of raw) {
    if (!r.o || !r.u) continue;
    const dup = `${r.u}|${letters(r.o)}`;
    if (seen.has(dup)) continue;
    seen.add(dup);
    const k = byPage.get(r.u.replace(/\/+$/, "")) ?? byHost.get(host(r.u));
    // A shared host (findland.app has several demo businesses) is matched by page only.
    const sure = k && (byPage.has(r.u.replace(/\/+$/, "")) || known.filter((x) => x.website && host(x.website) === host(r.u)).length === 1);
    if (k && sure) {
      const g = groups.get(k.doorId) ?? { known: k, name: k.name, rows: [] };
      g.rows.push(r);
      groups.set(k.doorId, g);
    } else if (r.b && ownPage(r.b, r.u)) {
      const key = `name:${letters(r.b).split(" ").filter(Boolean).slice(0, 2).join("")}`;
      const g = groups.get(key) ?? { name: r.b.trim(), rows: [] };
      g.rows.push(r);
      groups.set(key, g);
    }
  }

  const rows: CompareRow[] = [];
  for (const g of groups.values()) {
    const onKind = g.rows.filter((r) => kind.match.test(`${r.o} ${r.u}`));
    const pool = onKind.length ? onKind : g.rows;
    const priced = pool.filter((r) => price(r) !== undefined).sort((a, b) => price(a)! - price(b)!);
    const head = priced[0] ?? pool[0];
    const p = price(head);
    const offer = val(head.o, head.u, head.oe);
    if (!offer) continue;
    // A field the cheapest offer's page does not state is taken from another offer of the same business.
    const fill = (f: "d" | "g" | "i" | "h", e: "de" | "ge" | "ie" | "he") => {
      for (const r of [head, ...pool]) {
        const v = val(r[f], r.u, r[e]);
        if (v) return v;
      }
      return undefined;
    };
    rows.push({
      business: g.name,
      doorId: g.known?.doorId,
      website: g.known?.website ?? `https://${host(head.u)}`,
      offer,
      priceAdultEur: p,
      price: p === undefined ? undefined : val(`${p} €`, head.u, head.pe, String(Math.round(p))),
      duration: fill("d", "de"),
      groupSize: fill("g", "ge"),
      included: fill("i", "ie"),
      howToBook: fill("h", "he"),
      offersRead: pool.length,
    });
  }
  return rows.sort((a, b) => (a.priceAdultEur ?? Infinity) - (b.priceAdultEur ?? Infinity) || a.business.localeCompare(b.business));
}

export function pagesFor(kind: CompareKind, known: KnownBusiness[]): string[] {
  const pages = known.flatMap((k) => k.pages).filter((p) => !SKIP_PAGE.test(p));
  return cleanUrls(pages).slice(0, MAX_FETCH);
}

export async function buildTable(kind: CompareKind, town: string, known: KnownBusiness[]): Promise<CompareTable> {
  const t0 = Date.now();
  const pages = pagesFor(kind, known);
  const reuse = process.env.COMPARE_RESULT_SET;
  const first = reuse
    ? { resultSetId: reuse, totalRows: null, text: "" }
    : await select(extractionSql(kind, pages), `${kind.kind}: extract from ${pages.length} known pages plus search`);
  if (!first.resultSetId) throw new Error(`no result set id in the answer: ${first.text.slice(0, 300)}`);
  const warn = first.text.match(/WARNING:[^\n"]*/)?.[0];
  if (warn) console.log(`compare ${kind.kind}: ${warn}`);

  const raw: Raw[] = [];
  // An answer that is too large comes back as a 3 row preview: ask again for fewer rows.
  let size = PAGE;
  for (let offset = 0; offset < 1000; ) {
    const page = await select(pageSql(first.resultSetId, offset, size), `${kind.kind}: rows ${offset}..${offset + size}`);
    if (/^preview:/m.test(page.text)) {
      if (size === 1) offset += 1;
      else size = Math.max(1, Math.floor(size / 2));
      continue;
    }
    const rows = parseRows(page.text);
    raw.push(...rows);
    if (rows.length < size) break;
    offset += size;
  }
  return {
    kind: kind.kind,
    town,
    builtAt: new Date().toISOString(),
    buildSeconds: Math.round((Date.now() - t0) / 100) / 10,
    resultSetId: first.resultSetId,
    pagesRead: new Set(raw.map((r) => r.u)).size,
    extractedRows: first.totalRows ?? raw.length,
    rows: reduce(raw, kind, known),
  };
}
