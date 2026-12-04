import { z } from "zod";
import { payCreem, type PayDeps } from "@/pay/creem";
import { creemMode, type CreemMode } from "@/pay/mode";

// The numbers for /sales, read from CREEM itself on every load: paid payments since 08:20 Finnish time on
// 4 December 2026, without the team's own. Only live mode counts. Nothing about a buyer leaves this file
// except the time, the product and the amount.

export const SINCE = "2026-12-04T06:20:00Z"; // 08:20 in Finland (UTC+2)
const MAX_PAGES = 10;

const Tx = z.object({
  id: z.string(),
  status: z.string(),
  amount: z.number(),
  amount_paid: z.number().nullish(),
  currency: z.string(),
  customer: z.string().nullish(),
  created_at: z.number(),
});
const TxPage = z.object({ items: z.array(Tx), pagination: z.object({ next_page: z.number().nullish() }).optional() });
const Products = z.object({ items: z.array(z.object({ id: z.string(), name: z.string() })), pagination: z.object({ next_page: z.number().nullish() }).optional() });
const Customer = z.object({ email: z.string().optional() });

export type SaleRow = { at: string; product: string; cents: number; currency: string };
export type Sales = {
  mode: CreemMode;
  counted: boolean;
  since: string;
  readAt: string;
  orders: number;
  totals: { currency: string; cents: number }[];
  rows: SaleRow[];
  leftOut: number;
  note?: string;
};

export function teamEmails(env: Record<string, string | undefined> = process.env): Set<string> {
  return new Set((env.TEAM_EMAILS ?? "").split(/[,;\s]+/).map((e) => e.trim().toLowerCase()).filter(Boolean));
}

async function pages<T extends { pagination?: { next_page?: number | null } }>(path: (page: number) => string, schema: z.ZodType<T>, deps: PayDeps): Promise<T[]> {
  const out: T[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const { data } = await payCreem<unknown>("GET", path(page), undefined, deps);
    const parsed = schema.parse(data);
    out.push(parsed);
    if (!parsed.pagination?.next_page) break;
  }
  return out;
}

/**
 * `includeTest` is only for looking at the page before real payments are on: it reads the test store, and
 * the result says counted false.
 */
export async function readSales(deps: PayDeps & { includeTest?: boolean; now?: () => Date } = {}): Promise<Sales> {
  const env = deps.env ?? process.env;
  const mode = creemMode(env);
  const readAt = (deps.now ?? (() => new Date()))().toISOString();
  const empty = { mode, since: SINCE, readAt, orders: 0, totals: [], rows: [], leftOut: 0 };
  if (mode !== "live" && !deps.includeTest) {
    return { ...empty, counted: true, note: "Real payments are not switched on yet, so there are no real sales to count." };
  }

  const products = (await pages((p) => `/v1/products/search?page_number=${p}&page_size=100`, Products, deps)).flatMap((p) => p.items);
  const team = teamEmails(env);
  const emails = new Map<string, string | undefined>();
  const emailOf = async (customerId: string) => {
    if (!emails.has(customerId)) {
      const email = await payCreem<unknown>("GET", `/v1/customers?customer_id=${encodeURIComponent(customerId)}`, undefined, deps)
        .then((r) => Customer.parse(r.data).email?.toLowerCase())
        .catch(() => undefined);
      emails.set(customerId, email);
    }
    return emails.get(customerId);
  };

  const rows: SaleRow[] = [];
  const seen = new Set<string>();
  let leftOut = 0;
  for (const product of products) {
    const found = await pages(
      (p) => `/v1/transactions/search?status=paid&product_id=${product.id}&created_after=${encodeURIComponent(SINCE)}&page_number=${p}&page_size=100`,
      TxPage,
      deps,
    );
    for (const tx of found.flatMap((f) => f.items)) {
      if (seen.has(tx.id) || tx.status !== "paid" || tx.created_at < Date.parse(SINCE)) continue;
      seen.add(tx.id);
      // A buyer we cannot name is left out too: only a payment we can show is not ours is counted.
      const email = tx.customer ? await emailOf(tx.customer) : undefined;
      if (!email || team.has(email)) {
        leftOut += 1;
        continue;
      }
      rows.push({ at: new Date(tx.created_at).toISOString(), product: product.name, cents: tx.amount_paid ?? tx.amount, currency: tx.currency });
    }
  }
  rows.sort((a, b) => b.at.localeCompare(a.at));
  const sums = new Map<string, number>();
  for (const r of rows) sums.set(r.currency, (sums.get(r.currency) ?? 0) + r.cents);
  return {
    ...empty,
    counted: mode === "live",
    orders: rows.length,
    totals: [...sums].map(([currency, cents]) => ({ currency, cents })),
    rows,
    leftOut,
    note: mode === "live" ? undefined : "These are TEST payments from the test store. They are not sales and are not counted.",
  };
}
