// Run: pnpm dlx tsx --test src/availability/*.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { runBrowserCheck } from "@/availability/browser-check";
import { checkAvailability, getAvailability, type CheckDeps } from "@/availability/check";
import { DAILY_CAP, MAX_BROWSERS, SITE_GAP_MS, freeBrowserSlot, memoryLimitStore, takeBrowserSlot, takeDailyCheck, waitForSite } from "@/availability/limits";
import { operatorFor, pickProduct } from "@/availability/operators";

const DAY = Date.UTC(2026, 11, 6);
const slot = (startTime: string, availabilityCount: number, availabilityStatus = "AVAILABLE") => ({
  activityAvailability: { startTime, availabilityStatus, minParticipantsToBookNow: 1 },
  availabilityCount,
  closed: false,
});
const price = (people: number) => [
  { rateId: 7, priceDetails: { amount: 145 * people, currency: "EUR" }, priceByPricingCategory: [{ pricingCategoryId: 1, categoryPrice: "€145.00" }] },
];
const activity = {
  activity: {
    id: 36152,
    title: "Rovaniemi Northern Lights Photography Small-Group Tour",
    durationText: "5 hours",
    capacityType: "LIMITED",
    defaultRateId: 7,
    rates: [{ id: 7, title: "Aurora season", maxPerBooking: 16 }],
    pricingCategories: [{ id: 1, title: "Adults", defaultCategory: true, fullTitle: "Adults (13 - 99)" }],
  },
};

function deps(slots: ReturnType<typeof slot>[]) {
  const store = memoryLimitStore();
  const mem = store.mem;
  const calls: { url: string; method: string; body?: string }[] = [];
  const d: CheckDeps = {
    getDoor: async () => null,
    store,
    now: () => new Date("2026-12-04T10:00:00Z"),
    bokun: {
      gate: async () => 0,
      fetch: (async (url: string, init?: RequestInit) => {
        calls.push({ url, method: init?.method ?? "GET", body: init?.body as string | undefined });
        const month = {
          calendar: {
            weeks: [
              {
                days: [
                  { dateObj: DAY, activityAvailabilityStatus: "AVAILABLE", totalPriceByRate: price(2), availabilities: slots },
                  { dateObj: DAY + 86400000, activityAvailabilityStatus: "AVAILABLE", totalPriceByRate: price(2), availabilities: [slot("20:00", 8)] },
                ],
              },
            ],
          },
        };
        return new Response(JSON.stringify(init?.method === "POST" ? month : activity));
      }) as typeof fetch,
    },
  };
  return { d, calls, mem };
}

const ask = { businessId: "door-beyondarctic-com", date: "2026-12-06", people: 2, offer: "northern lights photography tour" };

test("free: times, price each and in total, the operator's own page, source and time read", async () => {
  const { d, calls } = deps([slot("20:00", 6), slot("22:00", 1)]);
  const r = await checkAvailability(ask, d);
  assert.equal(r.status, "done");
  assert.equal(r.available, true);
  assert.deepEqual(r.times.map((t) => [t.time, t.free]), [["20:00", true], ["22:00", false]]);
  assert.equal(r.pricePerPerson, 145);
  assert.equal(r.total, 290);
  assert.match(r.bookingUrl!, /^https:\/\/widgets\.bokun\.io\/online-sales\/[0-9a-f-]+\/experience\/36152$/);
  assert.equal(r.sourceUrl, r.bookingUrl);
  assert.equal(r.readAt, "2026-12-04T10:00:00.000Z");
  // Read only: the tour and the month. Never the cart, the checkout or a booking.
  assert.equal(calls.length, 2);
  for (const c of calls) assert.doesNotMatch(c.url, /cart|checkout|booking|reserve|customer|payment/i);
  assert.deepEqual(JSON.parse(calls[1].body!), { pricingCategories: [{ id: 1, quantity: 2 }] });
});

test("not free: says why and names other days, never guesses", async () => {
  const { d } = deps([slot("20:00", 1), slot("20:30", 0, "SOLD_OUT")]);
  const r = await checkAvailability(ask, d);
  assert.equal(r.available, false);
  assert.match(r.note, /only 1 left/);
  assert.deepEqual(r.otherFreeDates, ["2026-12-07"]);
});

test("no room on the asked day: the same answer has the next day and the operator's other tours of the same kind", async () => {
  const { d, calls } = deps([slot("20:00", 1)]);
  const r = await checkAvailability(ask, d);
  assert.equal(r.available, false);
  const day = r.alternatives?.find((a) => a.what === "another day");
  assert.deepEqual([day?.date, day?.times, day?.total], ["2026-12-07", ["20:00"], 290]);
  assert.match(r.note, /The next days for this tour: 2026-12-07 free at 20:00 \(€290 for 2\)/);
  // Other northern lights tours of the same operator were read too, at most 3, all with GET or the month read.
  assert.match(r.note, /We also read /);
  assert.ok(calls.length > 2 && calls.length <= 8);
  for (const c of calls) assert.ok(!/cart|checkout|booking/i.test(c.url));
});

test("no time left: other tours are named as not read, and nothing more is requested", async () => {
  const { d, calls } = deps([slot("20:00", 1)]);
  let clock = Date.parse("2026-12-04T10:00:00Z");
  d.now = () => new Date((clock += 2000));
  const r = await checkAvailability(ask, d);
  assert.equal(r.available, false);
  assert.equal(calls.length, 2);
  assert.ok((r.notChecked?.length ?? 0) > 0);
  assert.match(r.note, /not read yet/);
});

test("a tour sold only to groups says how many people it needs, not sold out", async () => {
  const group = { ...slot("11:30", 40, "NOT_ENOUGH_PAX"), activityAvailability: { startTime: "11:30", availabilityStatus: "NOT_ENOUGH_PAX", minParticipants: 10, minParticipantsToBookNow: 10 } };
  const { d } = deps([group]);
  const r = await checkAvailability(ask, d);
  assert.equal(r.available, false);
  assert.match(r.note, /11:30: needs at least 10 people/);
  assert.doesNotMatch(r.note, /sold out/);
});

test("second call within 15 minutes comes from the store, and get_availability returns it", async () => {
  const { d, calls } = deps([slot("20:00", 6)]);
  const first = await checkAvailability(ask, d);
  const again = await checkAvailability(ask, d);
  assert.equal(calls.length, 2);
  assert.equal(again.fromCache, true);
  assert.equal(again.readAt, first.readAt);
  const got = await getAvailability({ checkId: first.checkId! }, d);
  assert.ok(!("error" in got) && got.available === true);
});

test("their system fails: we say we do not know and give the plain link", async () => {
  const { d } = deps([]);
  d.bokun.fetch = (async () => new Response("no", { status: 503 })) as typeof fetch;
  const r = await checkAvailability(ask, d);
  assert.equal(r.status, "could_not_read");
  assert.equal(r.available, null);
  assert.match(r.note, /do not know/);
  assert.ok(r.bookingUrl);
});

test("no offer, an unknown offer or an unknown business: nothing is read", async () => {
  const { d, calls } = deps([slot("20:00", 6)]);
  const none = await checkAvailability({ ...ask, offer: undefined }, d);
  assert.equal(none.status, "choose_offer");
  assert.ok(none.offers!.length > 3);
  assert.equal((await checkAvailability({ ...ask, offer: "helicopter flight" }, d)).status, "choose_offer");
  assert.equal((await checkAvailability({ ...ask, businessId: "door-nobody" }, d)).status, "no_live_check");
  assert.equal((await checkAvailability({ ...ask, date: "2026-12-01" }, d)).status, "could_not_read");
  assert.equal(calls.length, 0);
});

test("the daily cap stops reading", async () => {
  const { d, calls, mem } = deps([slot("20:00", 6)]);
  mem.set("avail:day:2026-12-04", String(DAILY_CAP));
  const r = await checkAvailability(ask, d);
  assert.equal(r.status, "limit");
  assert.equal(calls.length, 0);
});

test("picks the plain tour for the traveller's words, and leaves other towns out", () => {
  const op = operatorFor("door-beyondarctic-com")!;
  assert.match(pickProduct(op, "northern lights photography small group", "2026-12-06")!.title, /Northern Lights Photography/);
  assert.equal(pickProduct(op, "", "2026-12-06"), null);
  assert.ok(op.products.every((p) => !/\bLevi\b|Ylläs|Saariselkä/.test(p.title)));
});

// What FareHarbor's own page reads for one time: the time itself (seats, ticket types), which price list applies, the prices.
const fhPage = (url: string, seats: number | null, tickets: [number, string, number][]) => {
  if (url.includes("/effective-sheets/")) return Response.json({ effective_sheets: { total_sheet: { pk: 5 } } });
  if (url.includes("/total-sheets/5/pricing/"))
    return Response.json({ price_previews: { details: { include_taxes: true }, customer_types: tickets.map(([pk, , cents]) => ({ customer_type_rate: pk, total: cents, booking_fee: 0 })) } });
  return Response.json({ availability: { bookable_capacity: seats, customer_type_rates: tickets.map(([pk, name]) => ({ pk, customer_prototype: { display_name: name, note: name === "Child" ? "Ages 3-12" : "" } })) } });
};

test("FareHarbor: times, seats, a link that opens that time, and the exact total for the group from the prices their page lists", async () => {
  const { d, calls } = deps([]);
  d.bokun.fetch = (async (url: string, init?: RequestInit) => {
    calls.push({ url, method: init?.method ?? "GET" });
    if (url.includes("/availabilities/date/"))
      return Response.json({
        availabilities: [
          { pk: 11, start_at: "2026-12-06T08:45:00", approximate_available_capacity: 6, is_bookable: true, is_sold_out: false, book_url: "/x/" },
          { pk: 12, start_at: "2026-12-06T13:00:00", is_bookable: false, is_sold_out: true },
          { pk: 13, start_at: "2026-12-06T15:00:00", is_bookable: true, is_bookable_only_by_phone: true },
        ],
      });
    return fhPage(url, 6, [[91, "Adult", 18500], [92, "Child", 14500]]);
  }) as typeof fetch;
  const r = await checkAvailability({ businessId: "door-arcticattitude-com", date: "2026-12-06", people: 2, offer: "5km husky sledding tour" }, d);
  assert.equal(r.status, "done");
  assert.equal(r.system, "FareHarbor");
  assert.equal(r.available, true);
  assert.deepEqual(r.times.map((t) => [t.time, t.free, t.note]), [["08:45", true, undefined], ["13:00", false, "sold out"], ["15:00", false, "by phone only"]]);
  assert.equal(r.times[0].seatsLeft, 6);
  assert.equal(r.bookingUrl, "https://fareharbor.com/embeds/book/arcticattitude/items/748241/availability/11/book/?full-items=yes");
  assert.match(r.bookingUrlOpens!, /already on 2026-12-06 at 08:45/);
  assert.deepEqual([r.pricePerPerson, r.total], [185, 370]);
  assert.match(r.priceNote!, /Price for 2 x Adult at 08:45, as their page lists it, taxes and fees included\. Other ticket types on their page: Child \(Ages 3-12\) €145/);
  assert.equal(calls.length, 4);
  for (const c of calls) {
    assert.equal(c.method, "GET");
    assert.ok(!/cart|\/book\/|bookings|queuing/.test(c.url));
  }
});

test("FareHarbor: a ticket sold per group or per sled gets no total, the page's prices are quoted as they are", async () => {
  const { d } = deps([]);
  d.bokun.fetch = (async (url: string) => {
    if (url.includes("/availabilities/date/")) return Response.json({ availabilities: [{ pk: 11, start_at: "2026-12-06T10:00:00", approximate_available_capacity: 4, is_bookable: true }] });
    return fhPage(url, 4, [[91, "Private tour", 60000]]);
  }) as typeof fetch;
  const r = await checkAvailability({ businessId: "door-arcticattitude-com", date: "2026-12-06", people: 2, offer: "5km husky sledding tour" }, d);
  assert.equal(r.total, undefined);
  assert.match(r.priceNote!, /Their page lists at 10:00: Private tour €600.*not priced per person/);
});

test("FareHarbor: a group is told free only where the seats were read", async () => {
  const { d } = deps([]);
  d.bokun.fetch = (async (url: string) => {
    if (url.includes("/availabilities/date/"))
      return Response.json({
        availabilities: [
          { pk: 11, start_at: "2026-12-06T08:45:00", approximate_available_capacity: 2, is_bookable: true },
          { pk: 12, start_at: "2026-12-06T13:00:00", is_bookable: true },
        ],
      });
    return Response.json({ items: [] });
  }) as typeof fetch;
  const r = await checkAvailability({ businessId: "door-arcticattitude-com", date: "2026-12-06", people: 6, offer: "5km husky sledding tour" }, d);
  assert.equal(r.available, null);
  assert.deepEqual(r.times.map((t) => [t.time, t.free]), [["08:45", false], ["13:00", false]]);
  assert.match(r.note, /could not confirm there is room for 6/);
  assert.match(r.bookingUrl!, /availability\/12\/book/);
});

test("FareHarbor: 0 seats in the day list of an open time means not shown, so the time's own seat number is read", async () => {
  const { d, calls } = deps([]);
  d.bokun.fetch = (async (url: string) => {
    calls.push({ url, method: "GET" });
    if (url.includes("/availabilities/date/")) return Response.json({ availabilities: [{ pk: 11, start_at: "2026-12-06T10:00:00", approximate_available_capacity: 0, is_bookable: true }] });
    return fhPage(url, 8, []);
  }) as typeof fetch;
  const r = await checkAvailability({ businessId: "door-arcticattitude-com", date: "2026-12-06", people: 2, offer: "5km husky sledding tour" }, d);
  assert.equal(r.available, true);
  assert.equal(r.times[0].seatsLeft, 8);
  assert.doesNotMatch(r.note, /only 0 left/);
});

test("Johku: the three reads its own page makes, all GET, with times and the exact total for the group", async () => {
  const { d, calls } = deps([]);
  d.bokun.fetch = (async (url: string, init?: RequestInit) => {
    calls.push({ url, method: init?.method ?? "GET" });
    if (url.includes("/availabledates/")) return Response.json([[15, -1], [16, 0], [17, -1]]);
    if (url.includes("/availabletimes/")) return Response.json({ starttimes: ["11.00"], endtimes: { "11.00": ["13.30"] } });
    return Response.json({ prices: { pricetiers: [{ id: 1, name: "Adult", price: "95" }, { id: 2, name: "Children (5-14)", price: "80" }] }, finalpricetotal: 190 });
  }) as typeof fetch;
  const r = await checkAvailability({ businessId: "door-reindeerfarmrovaniemi-fi", date: "2026-12-16", people: 2, offer: "reindeer farm visit" }, d);
  assert.equal(r.status, "done");
  assert.equal(r.system, "Johku");
  assert.equal(r.available, true);
  assert.deepEqual(r.times.map((t) => t.time), ["11:00"]);
  assert.deepEqual([r.pricePerPerson, r.total], [95, 190]);
  assert.equal(calls.length, 3);
  assert.match(calls[1].url, /availabletimes\/2026-12-16\.json\?count=2/);
  // 16 December 00:00 in Finland.
  assert.match(calls[2].url, /fullprices\.json\?date=1797372000&starttime=11\.00&endtime=13\.30&.*reservation_count=2&pricetier_1=2/);
  for (const c of calls) {
    assert.equal(c.method, "GET");
    assert.ok(!/cart|reserv(e|ation)\b|order|checkout/i.test(c.url.replace("reservation_count", "")));
  }
});

test("Johku: a day the calendar does not let you pick is not free, and the open days of the month are named", async () => {
  const { d, calls } = deps([]);
  d.bokun.fetch = (async (url: string) => {
    calls.push({ url, method: "GET" });
    return Response.json([[15, -1], [16, 0], [17, -1]]);
  }) as typeof fetch;
  d.now = () => new Date("2026-12-04T10:00:07Z");
  const r = await checkAvailability({ businessId: "door-reindeerfarmrovaniemi-fi", date: "2026-12-15", people: 2, offer: "reindeer farm visit" }, d);
  assert.equal(r.available, false);
  assert.deepEqual(r.otherFreeDates, ["2026-12-16"]);
  assert.match(r.note, /2026-12-16 open for 2/);
});

test("FareHarbor browser visit: opens the page of the open time, clicks only the close mark of a notice, and takes the total from what the page loaded", async () => {
  const store = memoryLimitStore();
  const jobs: { url: string; steps: unknown[]; readPosts: string[] }[] = [];
  const pending = { status: "checking" as const, checkId: "chk_t", businessId: "door-arcticattitude-com", businessName: "Arctic Attitude", offer: { id: "748241", name: "5km Husky" }, date: "2026-12-06", people: 2, available: null, times: [], note: "" };
  const day = (open: boolean) => Response.json({ availabilities: open ? [{ pk: 11, start_at: "2026-12-06T08:45:00", approximate_available_capacity: 6, is_bookable: true }] : [] });
  const run = (open: boolean) =>
    runBrowserCheck(pending, "https://findland.app", {
      store,
      now: () => new Date("2026-12-04T10:00:00Z"),
      reader: { gate: async () => 0, fetch: (async () => day(open)) as typeof fetch },
      read: async ({ job }) => {
        jobs.push(job);
        const captured = {
          slot: { availability: { bookable_capacity: 6, customer_type_rates: [{ pk: 91, customer_prototype: { display_name: "Adult" } }] } },
          prices: { price_previews: { details: { include_taxes: true }, customer_types: [{ customer_type_rate: 91, total: 18500, booking_fee: 0 }] } },
        };
        return { status: "done", captured, clicks: [], refused: [], blockedRequests: 0, screenshot: Buffer.from("x"), ms: 1 };
      },
    });
  const r = await run(true);
  assert.deepEqual([r.status, r.available, r.total, r.readBy], ["done", true, 370, "browser"]);
  assert.equal(r.screenshotUrl, "https://findland.app/api/availability/shot?checkId=chk_t");
  assert.equal(jobs[0].url, "https://fareharbor.com/embeds/book/arcticattitude/items/748241/availability/11/book/?full-items=yes");
  assert.deepEqual(jobs[0].steps, [{ do: "click", selector: ".flash-close", why: "close a notice" }]);
  assert.deepEqual(jobs[0].readPosts, []);
  // Nothing open that day: no browser is started.
  const none = await run(false);
  assert.deepEqual([none.status, none.available, none.screenshotUrl], ["done", false, undefined]);
  assert.equal(jobs.length, 1);
});

test("a refusal from their booking system does not start a browser", async () => {
  const { d } = deps([slot("20:00", 6)]);
  let started = 0;
  d.startBrowser = async () => (started++, true);
  d.bokun.fetch = (async () => new Response("no", { status: 403 })) as typeof fetch;
  const r = await checkAvailability(ask, d);
  assert.equal(r.status, "could_not_read");
  assert.equal(started, 0);
});

test("a burst of checks at the same instant cannot pass the daily cap or the 4 browsers", async () => {
  const store = memoryLimitStore();
  const taken = await Promise.all(Array.from({ length: 20 }, () => takeDailyCheck(store, 5)));
  assert.equal(taken.filter(Boolean).length, 5);
  const slots = await Promise.all(Array.from({ length: 10 }, () => takeBrowserSlot(store)));
  assert.equal(slots.filter((s) => s !== null).length, MAX_BROWSERS);
});

test("one request per site every 2 seconds", async () => {
  const store = memoryLimitStore();
  const t0 = Date.now();
  await waitForSite(store, "example.test");
  await waitForSite(store, "example.test");
  assert.ok(Date.now() - t0 >= SITE_GAP_MS - 50);
});

test("at most 4 browsers at once, and a daily count", async () => {
  const store = memoryLimitStore();
  const slots = [];
  for (let i = 0; i < MAX_BROWSERS; i++) slots.push(await takeBrowserSlot(store));
  assert.deepEqual(slots, [0, 1, 2, 3]);
  assert.equal(await takeBrowserSlot(store), null);
  await freeBrowserSlot(store, 2);
  assert.equal(await takeBrowserSlot(store), 2);
  assert.equal(await takeDailyCheck(store, 1), true);
  assert.equal(await takeDailyCheck(store, 1), false);
});
