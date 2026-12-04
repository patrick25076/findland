// Runs price_outlook on the stored file and prints the short form of each answer.
// Run: pnpm dlx tsx scripts/prices/try.ts
import { allPriceOffers, priceOutlook } from "@/prices/outlook";

async function main() {
  const typed = process.argv.slice(2).map((q) => ({ query: q }));
  const asks = typed.length ? typed : [
    ...allPriceOffers().map((o) => ({ query: `${o.business} ${o.product}` })),
    { query: "husky safari", date: "2026-12-24" },
    { query: "ice swimming" },
    { businessId: "door-huskypark-fi" },
  ];
  for (const ask of asks) {
    const out = await priceOutlook(ask, async (id) => ({ doorId: id }));
    if ("error" in out) {
      console.log(JSON.stringify(ask), out.error);
      continue;
    }
    console.log(`\n> ${JSON.stringify(ask)} -> count ${out.count}${out.count === 0 ? ` | ${out.note}` : ""}`);
    for (const o of out.outlooks) {
      console.log(`  ${o.business} | ${o.product} | ${o.readings} readings | now ${o.now.price} | year ago ${o.yearAgo?.price ?? "none"} | low ${o.lowest.price} ${o.lowest.date} | high ${o.highest.price} ${o.highest.date} | ${o.verdict} ${o.confidence}`);
      console.log(`  ${o.advice ?? o.facts.join(" ")}`);
    }
  }
}
main();
