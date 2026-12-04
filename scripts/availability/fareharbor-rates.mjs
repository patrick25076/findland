// Prints the ticket types and prices FareHarbor's public slot address shows for one time slot. Read only, GET.
// node scripts/availability/fareharbor-rates.mjs <shortname> <item pk> <date>
const [short, item, date] = process.argv.slice(2);
const headers = { "User-Agent": "FindlandBot/0.1 (+https://findland.app; read only availability check)", Accept: "application/json" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = async (path) => {
  const res = await fetch(`https://fareharbor.com${path}`, { headers, signal: AbortSignal.timeout(15000) });
  await sleep(2000);
  return res.json();
};
const day = await get(`/api/v1/companies/${short}/items/${item}/availabilities/date/${date}/`);
for (const s of day.availabilities ?? []) console.log("slot", s.pk, s.start_at, "approx capacity:", JSON.stringify(s.approximate_available_capacity), "bookable:", s.is_bookable, "sold out:", s.is_sold_out);
const a = (day.availabilities ?? []).find((s) => s.is_bookable);
if (a) {
  const d = await get(`/api/v1/companies/${short}/items/${item}/availabilities/${a.pk}/`);
  const av = d.availability;
  console.log("bookable_capacity", av.bookable_capacity, "capacity", av.capacity);
  for (const r of av.customer_type_rates ?? []) {
    const slim = (o, depth = 0) =>
      o && typeof o === "object" && !Array.isArray(o)
        ? Object.fromEntries(Object.entries(o).filter(([, v]) => v === null || typeof v !== "object" || depth < 1).map(([k, v]) => [k, slim(v, depth + 1)]))
        : Array.isArray(o) ? `[${o.length}]` : o;
    console.log("RATE", JSON.stringify(slim(r)).slice(0, 1600));
  }
}
