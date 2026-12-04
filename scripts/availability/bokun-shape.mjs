// Prints the shape of the two public addresses a Bokun calendar widget reads. Read only, 2 seconds apart.
// node scripts/availability/bokun-shape.mjs <channel> <activity id> <year> <month>
const [channel, id, year, month] = process.argv.slice(2);
const base = `https://widgets.bokun.io/widgets/${channel}`;
const headers = { "User-Agent": "FindlandBot/0.1 (+https://findland.app; read only availability check)", "Content-Type": "application/json" };
const cut = (v, n = 900) => JSON.stringify(v)?.slice(0, n);

let t = Date.now();
const a = await (await fetch(`${base}/activity/${id}?availabilityRequired=1&currency=EUR&lang=en_GB`, { headers, signal: AbortSignal.timeout(15000) })).json();
console.log("activity ms", Date.now() - t, Object.keys(a));
const act = a.activity;
console.log(Object.keys(act).join(" "));
for (const k of ["title", "pricingCategories", "rates", "startTimes", "durationText", "bookingType", "defaultRateId", "capacityType", "scheduleType", "dayBasedAvailability", "privateActivity", "slug", "baseLanguage", "vendor"]) console.log(k, cut(act[k]));
await new Promise((r) => setTimeout(r, 2000));
const cat = act.pricingCategories?.[0]?.id;
t = Date.now();
const res = await fetch(`${base}/activity/${id}/${year}/${month}?currency=EUR&lang=en_GB`, {
  method: "POST",
  headers,
  body: JSON.stringify({ pricingCategories: [{ id: cat, quantity: 2 }] }),
  signal: AbortSignal.timeout(15000),
});
console.log("calendar", res.status, "ms", Date.now() - t);
const c = (await res.json()).calendar;
console.log(Object.fromEntries(Object.entries(c).map(([k, v]) => [k, typeof v === "object" && v ? "..." : v])));
const days = c.weeks.flatMap((w) => w.days);
console.log(days.map((d) => `${new Date(d.dateObj).toISOString().slice(0, 10)}:${d.activityAvailabilityStatus}:${d.availabilities.length}`).join(" "));
const first = days.find((d) => d.availabilities.length);
console.log(cut(first, 4000));
