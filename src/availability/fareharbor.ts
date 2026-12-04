import { z } from "zod";
import type { AvailabilityTime } from "@/contracts/availability";
import { USER_AGENT, type BokunDeps, type BokunRead } from "@/availability/bokun";
import type { FareharborOperator, Product } from "@/availability/operators";

// FareHarbor: the operator's own booking page loads the day's time slots (with the seats left in each), a
// "from" price and which days are open from public addresses that need no key. We call exactly those, read
// only, with GET. We never open a cart and never send a booking form.

const HOST = "fareharbor.com";
const TIMEOUT_MS = 6_000;

const Slot = z.object({
  pk: z.number(),
  start_at: z.string(),
  approximate_available_capacity: z.number().nullable().optional(),
  is_sold_out: z.boolean().optional(),
  is_bookable: z.boolean().optional(),
  is_bookable_only_by_phone: z.boolean().optional(),
  is_waitlist: z.boolean().optional(),
  book_url: z.string().optional(),
});
const DaySchema = z.object({ availabilities: z.array(Slot).default([]) });
const SlotDetail = z.object({
  availability: z.object({
    bookable_capacity: z.number().nullable().optional(),
    customer_type_rates: z
      .array(z.object({ pk: z.number(), customer_prototype: z.object({ display_name: z.string().optional(), note: z.string().nullable().optional() }).optional() }))
      .default([]),
  }),
});
const Sheets = z.object({ effective_sheets: z.object({ total_sheet: z.object({ pk: z.number() }).nullable().optional() }) });
const Pricing = z.object({
  price_previews: z.object({
    details: z.object({ include_taxes: z.boolean().optional() }).optional(),
    customer_types: z.array(z.object({ customer_type_rate: z.number(), total: z.number(), booking_fee: z.number().optional() })).default([]),
  }),
});
// One read inside a page view already opened takes about this long.
const ONE_REQUEST_MS = 900;
const OpenDays = z.object({ availabilities: z.array(z.object({ date: z.string(), status: z.string() })).default([]) });

export const fareharborPage = (op: Pick<FareharborOperator, "shortname">, productId: number) =>
  `https://${HOST}/embeds/book/${op.shortname}/items/${productId}/?full-items=yes`;
export const fareharborSlotPage = (op: Pick<FareharborOperator, "shortname">, productId: number, slot: number) =>
  `https://${HOST}/embeds/book/${op.shortname}/items/${productId}/availability/${slot}/book/?full-items=yes`;

// samePage: a read that belongs to the page view just opened (one time slot: its seats, its price list, its
// prices). The 2 second turn is taken once per page view, as for a visitor whose browser loads them together.
async function get<T>(deps: BokunDeps, what: string, path: string, schema: z.ZodType<T>, samePage = false): Promise<T> {
  if (!samePage) await deps.gate(HOST);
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

/**
 * The price for the group from what their page lists for one time: its ticket types and the price of each.
 * Takes the two answers as their page got them (also from a browser visit). Empty when they are not in the known form.
 */
export function ticketPrice(detailJson: unknown, pricingJson: unknown, people: number, time: string): { pricePerPerson?: number; total?: number; priceNote?: string } {
  const detail = SlotDetail.safeParse(detailJson);
  const pricing = Pricing.safeParse(pricingJson);
  if (!detail.success || !pricing.success) return {};
  const tickets = detail.data.availability.customer_type_rates
    .map((r) => {
      const p = pricing.data.price_previews.customer_types.find((c) => c.customer_type_rate === r.pk);
      const name = [r.customer_prototype?.display_name, r.customer_prototype?.note ? `(${r.customer_prototype.note})` : ""].filter(Boolean).join(" ");
      return p && name ? { name, plain: r.customer_prototype?.display_name ?? "", euros: (p.total + (p.booking_fee ?? 0)) / 100 } : null;
    })
    .filter((x): x is { name: string; plain: string; euros: number } => x !== null);
  const taxes = pricing.data.price_previews.details?.include_taxes ? ", taxes and fees included" : "";
  // A total only for a ticket sold per person. "Private tour" or "Sled" tickets are per group or per vehicle.
  const person = tickets.find((x) => /^(adults?|persons?|people|guests?|participants?|travell?ers?|aikuinen)\b/i.test(x.plain.trim()));
  const list = (xs: typeof tickets) => xs.map((x) => `${x.name} €${x.euros}`).join(", ");
  if (person) {
    const rest = tickets.filter((x) => x !== person);
    return {
      pricePerPerson: person.euros,
      total: Math.round(person.euros * people * 100) / 100,
      priceNote: `Price for ${people} x ${person.name} at ${time}, as their page lists it${taxes}.${rest.length ? ` Other ticket types on their page: ${list(rest)}.` : ""}`,
    };
  }
  if (tickets.length) return { priceNote: `Their page lists at ${time}: ${list(tickets)}${taxes}. These are not priced per person, so the total depends on the tickets you pick.` };
  return {};
}

/** Which of these days the tour is open online. One request. Says nothing about times or seats. */
export async function fareharborOpenDays(op: FareharborOperator, product: Product, from: string, to: string, deps: BokunDeps): Promise<string[]> {
  const r = await get(deps, `open days ${product.id} ${from}..${to}`, `/api/embed/${op.shortname}/bookability/v1/?start_date=${from}&end_date=${to}&item_pks=${product.id}`, OpenDays);
  return r.availabilities.filter((d) => d.status === "bookable").map((d) => d.date);
}

export async function readFareharbor(op: FareharborOperator, product: Product, date: string, people: number, deps: BokunDeps, opts: { price?: boolean; seats?: boolean } = {}): Promise<BokunRead> {
  const base = `/api/v1/companies/${op.shortname}/items/${product.id}`;
  const day = await get(deps, `day ${product.id} ${date}`, `${base}/availabilities/date/${date}/`, DaySchema);
  // The price is read only when something is open: with no room, the time goes to the operator's other tours.
  const anyOpen = day.availabilities.some((x) => x.is_bookable && !x.is_sold_out && !x.is_bookable_only_by_phone && !x.is_waitlist);

  const hhmm = (s: string) => s.slice(11, 16);
  const openSlot = (x: z.infer<typeof Slot>) => Boolean(x.is_bookable) && !x.is_sold_out && !x.is_bookable_only_by_phone && !x.is_waitlist;
  // The day list gives a seat number for some operators and 0 for those who hide it there (seen: 0 in the
  // list, 8 in the slot). So 0 on an open time means "not shown", and the slot itself is read for the first one.
  const seatsOf = new Map<number, number>();
  for (const x of day.availabilities) if (openSlot(x) && (x.approximate_available_capacity ?? 0) > 0) seatsOf.set(x.pk, x.approximate_available_capacity!);
  const firstOpen = day.availabilities.filter(openSlot).sort((a, b) => a.start_at.localeCompare(b.start_at))[0];
  // The time's own read gives its seats and its ticket types.
  let detail: z.infer<typeof SlotDetail> | null = null;
  if (firstOpen && (opts.price !== false || (!seatsOf.has(firstOpen.pk) && opts.seats !== false))) {
    detail = await get(deps, `slot ${firstOpen.pk}`, `${base}/availabilities/${firstOpen.pk}/`, SlotDetail).catch(() => null);
    const n = detail?.availability.bookable_capacity;
    if (typeof n === "number") seatsOf.set(firstOpen.pk, n);
  }

  // The prices their page lists for this time, per ticket type, taxes and fees in: two more reads the page
  // itself makes (which price list applies, then the prices). The price list is kept for a day.
  let pricePerPerson: number | undefined;
  let total: number | undefined;
  let priceNote: string | undefined;
  if (firstOpen && detail && opts.price !== false) {
    const left = () => deps.timeLeft?.() ?? Infinity;
    // The price list changes with the season, so it is kept per day asked.
    const key = `avail:fh:sheet:${op.shortname}:${product.id}:${date}`;
    let sheet = Number(await deps.cache?.getCached(key).catch(() => null)) || undefined;
    if (!sheet && left() > 2 * ONE_REQUEST_MS) {
      const s = await get(deps, `price list ${firstOpen.pk}`, `/api/v1/companies/${op.shortname}/availabilities/${firstOpen.pk}/effective-sheets/?asn=undefined`, Sheets, true).catch(() => null);
      sheet = s?.effective_sheets.total_sheet?.pk;
      if (sheet) await deps.cache?.setCached(key, String(sheet), 24 * 3600).catch(() => {});
    }
    const pricing =
      sheet && left() > ONE_REQUEST_MS
        ? await get(deps, `prices ${firstOpen.pk}`, `/api/v1/companies/${op.shortname}/total-sheets/${sheet}/pricing/availabilities/${firstOpen.pk}/`, Pricing, true).catch(() => null)
        : null;
    if (pricing) ({ pricePerPerson, total, priceNote } = ticketPrice(detail, pricing, people, hhmm(firstOpen.start_at)));
  }
  const sorted = day.availabilities
    .map((s, i) => {
      const isOpen = openSlot(s);
      const seats = seatsOf.get(s.pk);
      // For one person an open time is enough. For more we say "free" only where the page gives the seats.
      const fits = isOpen && (seats !== undefined ? seats >= people : people === 1);
      const unsure = isOpen && seats === undefined && people > 1;
      return {
        time: hhmm(s.start_at),
        free: fits,
        seatsLeft: isOpen ? seats : undefined,
        bookingUrl: fits || unsure ? fareharborSlotPage(op, product.id, s.pk) : undefined,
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
                    : seats === undefined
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
  // null: some times are open but their page does not give the seats.
  const available = free.length > 0 ? true : maybe.length > 0 ? null : false;

  const seatsLine = free
    .filter((t) => t.seatsLeft !== undefined)
    .slice(0, 4)
    .map((t) => `${t.seatsLeft} ${t.seatsLeft === 1 ? "seat" : "seats"} left at ${t.time}`)
    .join(", ");
  const also = maybe.length ? ` Also open, room for ${people} not confirmed: ${maybe.map((t) => t.time).join(", ")}.` : "";
  let note: string;
  if (available) note = `Open on ${date}: ${free.map((t) => t.time).join(", ")}.${seatsLine ? ` About ${seatsLine}.` : ""}${also}`;
  else if (available === null)
    note = `Open online on ${date} at ${maybe.map((t) => t.time).join(", ")}, but we could not confirm there is room for ${people}: their page shows the seats when you pick the time.`;
  else if (times.length > 0) note = `No room for ${people} online on ${date}. ${times.slice(0, 4).map((t) => `${t.time}: ${t.note ?? "not free"}`).join(", ")}${times.length > 4 ? ` and ${times.length - 4} more times` : ""}.`;
  else note = `Not bookable online on ${date}: their calendar shows nothing on sale that day. It does not say if that means sold out, closed or not running.`;

  const page = fareharborPage(op, product.id);
  const first = free[0] ?? maybe[0];
  return {
    offer: { id: String(product.id), name: product.title },
    available,
    times,
    pricePerPerson,
    total,
    currency: priceNote ? "EUR" : undefined,
    priceNote: priceNote ?? (opts.price === false || !anyOpen ? undefined : "Their page shows the price after you pick the tickets."),
    otherFreeDates: [],
    sourceUrl: page,
    bookingUrl: first?.bookingUrl ?? page,
    bookingUrlOpens: first?.bookingUrl ? `${op.name}'s own booking page, already on ${date} at ${first.time}. Choose the tickets there and pay ${op.name} directly. Findland takes no money.` : undefined,
    note,
  };
}
