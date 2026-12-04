// Prints one FareHarbor time slot in full: where the price and the seats are. Read only.
// node scripts/availability/fareharbor-slot.mjs <shortname> <item pk> <availability pk>
const [short, item, pk] = process.argv.slice(2);
const headers = { "User-Agent": "FindlandBot/0.1 (+https://findland.app; read only availability check)", Accept: "application/json" };
const res = await fetch(`https://fareharbor.com/api/v1/companies/${short}/items/${item}/availabilities/${pk}/`, { headers, signal: AbortSignal.timeout(15000) });
const j = await res.json();
const a = j.availability ?? j;
console.log(res.status, Object.keys(a).join(" "));
const strip = (o) => JSON.stringify(o, (k, v) => (k === "company" || k === "item" || k === "image_cdn_url" ? undefined : v));
for (const k of ["capacity", "approximate_available_capacity", "minimum_party_size", "maximum_party_size", "is_bookable", "booking_restriction"]) console.log(k, strip(a[k])?.slice(0, 300));
for (const r of (a.customer_type_rates ?? []).slice(0, 3)) console.log("RATE", strip(r).slice(0, 1400));
