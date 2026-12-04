// Prints the shape of the public addresses a FareHarbor booking page reads. Read only, 2 seconds apart.
// node scripts/availability/fareharbor-shape.mjs <shortname> [item pk] [date]
const [short, itemArg, date = "2026-12-07"] = process.argv.slice(2);
const headers = { "User-Agent": "FindlandBot/0.1 (+https://findland.app; read only availability check)", Accept: "application/json" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = async (path) => {
  const t = Date.now();
  const res = await fetch(`https://fareharbor.com${path}`, { headers, signal: AbortSignal.timeout(15000) });
  const text = await res.text();
  console.log(`\n${res.status} ${Date.now() - t}ms ${path} (${text.length} bytes)`);
  await sleep(2000);
  try {
    return JSON.parse(text);
  } catch {
    console.log(text.slice(0, 200));
    return null;
  }
};
const items = await get(`/api/v1/companies/${short}/items/`);
for (const i of items?.items ?? []) console.log(i.pk, "|", i.name, "|", i.is_archived ? "archived" : "", i.is_private ? "private" : "", "|", i.location ?? "");
const item = itemArg ?? items?.items?.[0]?.pk;
const [y, m] = date.split("-");
const b = await get(`/api/embed/${short}/bookability/v1/?start_date=${y}-${m}-01&end_date=${y}-${m}-31&item_pks=${item}&allow_unlisted_items=yes`);
console.log(JSON.stringify(b).slice(0, 700));
const day = await get(`/api/v1/companies/${short}/items/${item}/availabilities/date/${date}/`);
const a = day?.availabilities?.[0];
if (a) {
  console.log(Object.keys(a).join(" "));
  console.log(JSON.stringify({ ...a, item: undefined, customer_type_rates: undefined }).slice(0, 1500));
  console.log("RATE", JSON.stringify(a.customer_type_rates?.[0]).slice(0, 1500));
} else console.log(JSON.stringify(day).slice(0, 600));
