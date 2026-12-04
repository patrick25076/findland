import { z } from "zod";
import type { AvailabilityTime } from "@/contracts/availability";
import { USER_AGENT, type BokunDeps, type BokunRead } from "@/availability/bokun";
import type { JohkuOperator, Product } from "@/availability/operators";

// Johku: the product page of the operator's own shop loads the open days of a month, the start times of a day
// and the price for the chosen group from public addresses that need no key. We call exactly those, read only,
// with GET: the same three reads the page makes when a visitor picks a date. No cart, no seat reservation.

const TIMEOUT_MS = 6_000;

// [[day of month, value]]: the page lets a visitor pick the days whose value is 0 or more.
const MonthSchema = z.array(z.tuple([z.number(), z.number()]));
const TimesSchema = z.object({
  starttimes: z.array(z.string()).default([]),
  // An empty list when there are no times, a map from start time to end times otherwise.
  endtimes: z.union([z.record(z.string(), z.array(z.string())), z.array(z.unknown())]).default({}),
});
const PriceSchema = z.object({
  prices: z.object({ pricetiers: z.array(z.object({ id: z.number(), name: z.string(), price: z.union([z.string(), z.number()]) })).default([]) }).optional(),
  finalpricetotal: z.number().optional(),
});

export const johkuPage = (op: Pick<JohkuOperator, "origin">, product: Pick<Product, "path">) => `${op.origin}${product.path ?? "/en_US"}`;

async function get<T>(op: JohkuOperator, deps: BokunDeps, what: string, path: string, schema: z.ZodType<T>): Promise<T> {
  const host = new URL(op.origin).hostname;
  await deps.gate(host);
  const t = Date.now();
  let outcome = "error";
  try {
    const res = await deps.fetch(`${op.origin}${path}`, { method: "GET", headers: { "User-Agent": USER_AGENT, Accept: "application/json" }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) {
      outcome = `error ${res.status}`;
      throw new Error(`their booking system answered ${res.status}`);
    }
    const parsed = schema.safeParse(await res.json());
    if (!parsed.success) {
      outcome = "error shape";
      throw new Error("their booking system answered in a form we could not read");
    }
    outcome = "ok";
    return parsed.data;
  } finally {
    console.log(`[availability] johku ${what} ${Date.now() - t}ms ${outcome}`);
  }
}

/** Midnight of this day in Finland, in seconds: the form their price address takes a date in. */
export function finnishMidnight(date: string): number {
  const utc = Date.parse(`${date}T00:00:00Z`);
  for (const hours of [2, 3]) {
    const at = utc - hours * 3600_000;
    const shown = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Helsinki", hour: "2-digit", hourCycle: "h23" }).format(new Date(at));
    if (shown === "00") return at / 1000;
  }
  return (utc - 2 * 3600_000) / 1000;
}

const clock = (t: string) => t.replace(".", ":");

export async function readJohku(op: JohkuOperator, product: Product, date: string, people: number, deps: BokunDeps, opts: { price?: boolean } = {}): Promise<BokunRead> {
  const page = johkuPage(op, product);
  const month = `${date.slice(0, 7)}-01`;
  const day = Number(date.slice(8, 10));
  const cal = await get(
    op,
    deps,
    `month ${product.id} ${month}`,
    `/api/${op.shop}/products/${product.id}/availabledates/${month}.json?field=hourlyfrom&count=${people}&resource_count=1&mode=hours&required_resources&extra=0`,
    MonthSchema,
  );
  const openDays = cal.filter(([, v]) => v >= 0).map(([d]) => `${date.slice(0, 8)}${String(d).padStart(2, "0")}`);
  // Every day of the month: a day their calendar does not list is not on sale.
  const lastDay = new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)), 0)).getUTCDate();
  const days = Array.from({ length: lastDay }, (_, i) => ({
    date: `${date.slice(0, 8)}${String(i + 1).padStart(2, "0")}`,
    times: [] as string[],
    open: cal.some(([d, v]) => d === i + 1 && v >= 0),
  }));
  const base = { offer: { id: String(product.id), name: product.title }, sourceUrl: page, bookingUrl: page, days };
  const others = openDays
    .filter((d) => d !== date)
    .sort((a, b) => Math.abs(Date.parse(a) - Date.parse(date)) - Math.abs(Date.parse(b) - Date.parse(date)))
    .slice(0, 5)
    .sort();
  const othersLine = others.length ? ` Open for ${people} the same month: ${others.join(", ")}.` : ` No other day that month is open for ${people} either.`;

  if (!cal.some(([d, v]) => d === day && v >= 0)) {
    return { ...base, available: false, times: [], otherFreeDates: others, note: `Not bookable online for ${people} on ${date}: their calendar does not let you pick that day. It does not say if that means sold out, closed or not running.${othersLine}` };
  }

  const t = await get(op, deps, `times ${product.id} ${date}`, `/api/${op.shop}/en_US/products/${product.id}/availabletimes/${date}.json?count=${people}&extra=0`, TimesSchema);
  const times: AvailabilityTime[] = t.starttimes.map((s) => ({ time: clock(s), free: true })).sort((a, b) => a.time.localeCompare(b.time));
  if (times.length === 0) {
    return { ...base, available: false, times: [], otherFreeDates: others, note: `No start time with room for ${people} on ${date}.${othersLine}` };
  }

  // The price their page shows for this group at the first start time, everyone on the first ticket type.
  let pricePerPerson: number | undefined;
  let total: number | undefined;
  let priceNote: string | undefined;
  const first = t.starttimes.slice().sort()[0];
  const end = Array.isArray(t.endtimes) ? undefined : t.endtimes[first]?.[0];
  if (opts.price !== false && end) {
    const p = await get(
      op,
      deps,
      `price ${product.id} ${date} ${first}`,
      `/api/${op.shop}/en_US/products/${product.id}/fullprices.json?date=${finnishMidnight(date)}&starttime=${first}&endtime=${end}&mode=hours&resource_count=1&reservation_count=${people}&pricetier_1=${people}`,
      PriceSchema,
    ).catch(() => null);
    const tiers = (p?.prices?.pricetiers ?? []).map((x) => ({ ...x, euros: Number(x.price) })).filter((x) => x.euros > 0);
    const list = (xs: typeof tiers) => xs.map((x) => `${x.name} €${x.euros}`).join(", ");
    const asked = tiers.find((x) => x.id === 1);
    const adults = tiers.filter((x) => /^(adults?|aikui|persons?|people)/i.test(x.name.trim()));
    if (p?.finalpricetotal && asked) {
      // The total their own price address worked out for this group.
      total = p.finalpricetotal;
      pricePerPerson = asked.euros;
      const rest = tiers.filter((x) => x !== asked);
      priceNote = `Price for ${people} x ${asked.name} at ${clock(first)}${rest.length ? `. Other ticket types on their page: ${list(rest)}` : ""}`;
    } else if (adults.length === 1) {
      pricePerPerson = adults[0].euros;
      total = Math.round(adults[0].euros * people * 100) / 100;
      const rest = tiers.filter((x) => x !== adults[0]);
      priceNote = `Price for ${people} x ${adults[0].name} at ${clock(first)}, as their page lists it${rest.length ? `. Other ticket types on their page: ${list(rest)}` : ""}`;
    } else if (tiers.length) {
      // More than one adult ticket (a snowmobile driven alone or shared): the traveller chooses, we do not.
      priceNote = `Their page lists at ${clock(first)}: ${list(tiers)}. The total depends on the tickets you pick.`;
    }
  }

  return {
    ...base,
    available: true,
    times,
    pricePerPerson,
    total,
    currency: total !== undefined ? "EUR" : undefined,
    priceNote: priceNote ?? "Their page shows the price after you pick the tickets.",
    otherFreeDates: [],
    bookingUrlOpens: `${op.name}'s own booking page for this. Pick ${date} and ${people} ${people === 1 ? "person" : "people"} there, then pay ${op.name} directly. Findland takes no money.`,
    note: `Free on ${date} for ${people}: ${times.map((x) => x.time).join(", ")}.`,
  };
}
