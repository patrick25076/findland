// Prints what FareHarbor's public read addresses say about several tours at once and about prices in a time slot.
// Read only, GET, 2 seconds apart. node scripts/availability/fareharbor-more.mjs <shortname> <item pks, comma> <from> <to>
const [short, items, from, to] = process.argv.slice(2);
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
const b = await get(`/api/embed/${short}/bookability/v1/?start_date=${from}&end_date=${to}&item_pks=${items}&allow_unlisted_items=yes`);
console.log(JSON.stringify(b).slice(0, 1800));
const first = items.split(",")[0];
const day = await get(`/api/v1/companies/${short}/items/${first}/availabilities/date/${from}/`);
const a = day?.availabilities?.[0];
if (a) {
  console.log("slot keys:", Object.keys(a).join(" "));
  for (const r of a.customer_type_rates ?? []) {
    console.log("RATE keys:", Object.keys(r).join(" "));
    console.log(JSON.stringify({ ...r, customer_prototype: r.customer_prototype && { display_name: r.customer_prototype.display_name, total: r.customer_prototype.total, total_including_tax: r.customer_prototype.total_including_tax }, customer_type: r.customer_type && { singular: r.customer_type.singular, note: r.customer_type.note } }).slice(0, 900));
  }
  const d = await get(`/api/v1/companies/${short}/items/${first}/availabilities/${a.pk}/`);
  const av = d?.availability ?? {};
  console.log("detail keys:", Object.keys(av).join(" "));
  console.log(JSON.stringify({ ...av, item: undefined, customer_type_rates: undefined }).slice(0, 1200));
}
