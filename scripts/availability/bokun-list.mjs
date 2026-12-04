// Prints what a Bokun channel sells (the search its product list widget runs). Read only.
// node scripts/availability/bokun-list.mjs <channel>
const [channel] = process.argv.slice(2);
const headers = { "User-Agent": "FindlandBot/0.1 (+https://findland.app; read only availability check)", "Content-Type": "application/json" };
const res = await fetch(`https://widgets.bokun.io/widgets/${channel}/search?currency=EUR&lang=en_GB`, {
  method: "POST",
  headers,
  body: JSON.stringify({ textFilter: { text: "", wildcard: true }, page: 1, pageSize: 100, sortOrder: "ASC", sortField: "BEST_SELLING_GLOBAL" }),
  signal: AbortSignal.timeout(15000),
});
const j = await res.json();
console.log(res.status, Object.keys(j), j.totalHits);
const items = j.items ?? [];
if (items[0]) console.log(Object.keys(items[0]).join(" "), "\n", JSON.stringify(items[0]).slice(0, 1500));
for (const i of items) console.log(i.id, "|", i.title, "|", i.price, "|", i.durationText ?? "", "|", i.productCategory ?? "");
