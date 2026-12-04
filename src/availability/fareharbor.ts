import { z } from "zod";
import type { AvailabilityTime } from "@/contracts/availability";
import { USER_AGENT, type BokunDeps, type BokunRead } from "@/availability/bokun";
import type { FareharborOperator, Product } from "@/availability/operators";

// FareHarbor: the operator's own booking page loads the day's time slots, the seats of a slot and a "from"
// price from public addresses that need no key. We call exactly those, read only, with GET.
// We never open a cart and never send a booking form.

const HOST = "fareharbor.com";
const TIMEOUT_MS = 6_000;

const Slot = z.object({
  pk: z.number(),
  start_at: z.string(),
  is_sold_out: z.boolean().optional(),
  is_bookable: z.boolean().optional(),
  is_bookable_only_by_phone: z.boolean().optional(),
  is_waitlist: z.boolean().optional(),
  book_url: z.string().optional(),
});
const DaySchema = z.object({ availabilities: z.array(Slot).default([]) });
const SlotDetail = z.object({ availability: z.object({ bookable_capacity: z.number().nullable().optional() }) });
const Preview = z.object({
  items: z.array(z.object({ id: z.number(), price: z.object({ low: z.number().nullable() }).nullable().optional() })).default([]),
  details: z.object({ currency: z.string().optional(), currency_decimal_places: z.number().optional(), prices_include_taxes: z.boolean().optional() }).optional(),
});

export const fareharborPage = (op: Pick<FareharborOperator, "shortname">, productId: number) =>
  `https://${HOST}/embeds/book/${op.shortname}/items/${productId}/?full-items=yes`;
const slotPage = (op: Pick<FareharborOperator, "shortname">, productId: number, slot: number) =>
  `https://${HOST}/embeds/book/${op.shortname}/items/${productId}/availability/${slot}/book/?full-items=yes`;

async function get<T>(deps: BokunDeps, what: string, path: string, schema: z.ZodType<T>): Promise<T> {
  await deps.gate(HOST);
  const t = Date.now();
  let outcome = "error";
  try {
    const res = await deps.fetch(`https://${HOST}${path}`, {
      method: "GET",
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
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
    console.log(`[availability] fareharbor ${what} ${Date.now() - t}ms ${outcome}`);
  }
}

export async function readFareharbor(op: FareharborOperator, product: Product, date: string, people: number, deps: BokunDeps): Promise<BokunRead> {
  const base = `/api/v1/companies/${op.shortname}/items/${product.id}`;
  const day = await get(deps, `day ${product.id} ${date}`, `${base}/availabilities/date/${date}/`, DaySchema);
  const open = day.availabilities.filter((s) => s.is_bookable && !s.is_sold_out && !s.is_bookable_only_by_phone && !s.is_waitlist);

  // Seats are shown only inside one slot. We read the first open one: at most 3 requests per check.
  let seats: number | undefined;
  if (open[0]) {
    const detail = await get(deps, `slot ${open[0].pk}`, `${base}/availabilities/${open[0].pk}/`, SlotDetail).catch(() => null);
    seats = detail?.availability.bookable_capacity ?? undefined;
  }
  const preview = await get(deps, `price ${product.id}`, `/api/embed/${op.shortname}/price-preview/per-item/v2/?item_pks=${product.id}`, Preview).catch(() => null);
  const low = preview?.items.find((i) => i.id === product.id)?.price?.low;
  const from = typeof low === "number" ? low / 10 ** (preview?.details?.currency_decimal_places ?? 2) : undefined;

  const hhmm = (s: string) => s.slice(11, 16);
  const sorted = day.availabilities
    .map((s, i) => {
      const isOpen = open.includes(s);
      const first = s === open[0];
      // Seats are known for the first open time only. For one person an open time is enough; for more we say
      // "free" only where the seats were read.
      const known = first && seats !== undefined;
      const fits = isOpen && (known ? seats! >= people : people === 1);
      const unsure = isOpen && !known && people > 1;
      return {
        time: hhmm(s.start_at),
        free: fits,
        seatsLeft: first ? seats : undefined,
        bookingUrl: fits || unsure ? slotPage(op, product.id, s.pk) : undefined,
        note: s.is_sold_out
          ? "sold out"
          : s.is_bookable_only_by_phone
            ? "by phone only"
            : s.is_waitlist
              ? "waiting list only"
              : !s.is_bookable
                ? "not bookable online"
                : unsure
                  ? `open on their page, room for ${people} not confirmed`
                  : !fits
                    ? `only ${seats} left`
                    : !known
                      ? "open on their page, seats not shown"
                      : undefined,
        unsure,
        order: i,
      };
    })
    .sort((a, b) => a.time.localeCompare(b.time) || a.order - b.order);
  const free = sorted.filter((t) => t.free);
  const maybe = sorted.filter((t) => t.unsure);
  const times: AvailabilityTime[] = sorted.map((t) => ({ time: t.time, free: t.free, seatsLeft: t.seatsLeft, bookingUrl: t.bookingUrl, note: t.note }));
  // null: some times are open but we did not read how many seats they have.
  const available = free.length > 0 ? true : maybe.length > 0 ? null : false;

  let note: string;
  const also = maybe.length ? ` Also open, room for ${people} not confirmed: ${maybe.map((t) => t.time).join(", ")}.` : "";
  if (available) note = `Open on ${date}: ${free.map((t) => t.time).join(", ")}.${seats !== undefined ? ` ${seats} seats left at ${hhmm(open[0].start_at)}.` : ""}${also}`;
  else if (available === null)
    note = `Open online on ${date} at ${maybe.map((t) => t.time).join(", ")}, but we could not confirm there is room for ${people}: their page shows the seats when you pick the time.${seats !== undefined ? ` ${hhmm(open[0].start_at)} has only ${seats} left.` : ""}`;
  else if (times.length > 0) note = `No room for ${people} online on ${date}. ${times.map((t) => `${t.time}: ${t.note ?? "not free"}`).join(", ")}.`;
  else note = `Not bookable online on ${date}: their calendar shows nothing on sale that day. It does not say if that means sold out, closed or not running.`;

  const page = fareharborPage(op, product.id);
  return {
    offer: { id: String(product.id), name: product.title },
    available,
    times,
    currency: from !== undefined ? (preview?.details?.currency ?? "EUR") : undefined,
    priceNote:
      from !== undefined
        ? `From €${from} per person on their page${preview?.details?.prices_include_taxes ? ", taxes included" : ""}. The exact price for ${people} depends on ticket type and group size: it shows on their page before you pay.`
        : "Their page shows the price after you pick the tickets.",
    otherFreeDates: [],
    sourceUrl: page,
    bookingUrl: (free[0] ?? maybe[0])?.bookingUrl ?? page,
    bookingUrlOpens: (free[0] ?? maybe[0])?.bookingUrl ? `${op.name}'s own booking page, already on ${date} at ${(free[0] ?? maybe[0]).time}. Choose the tickets there and pay ${op.name} directly. Findland takes no money.` : undefined,
    note,
  };
}
