import { eatAnswer, loadPlaces } from "@/recommend/eat";

// The eight eating questions, answered from the data we hold. Run: pnpm dlx tsx scripts/recommend/eat.ts
const today = process.argv[2] ?? "2026-12-04";
const asks: [string, object | undefined][] = [
  ["family dinner with local food, child of 6", { adults: 2, children: [6] }],
  ["vegetarian dinner for a couple", { adults: 2 }],
  ["cheap lunch near the station", { budget: "low" }],
  ["reindeer dinner for four", { adults: 4 }],
  ["a cafe on a cold afternoon", { avoid: ["cold for long"] }],
  ["dinner late on a Sunday", undefined],
  ["something to eat near Santa Claus Village", undefined],
  ["a special dinner for two", { adults: 2, budget: "high" }],
];
const places = loadPlaces();
console.log(`${places.length} places held`);
for (const [need, t] of asks) {
  const a = eatAnswer(need, t as never, today, "script", places) as Record<string, any>;
  console.log(`\n=== ${need}`);
  if (a.thin === true) {
    console.log("THIN:", a.summary);
    continue;
  }
  for (const k of ["best", "cheaper", "different"]) {
    const v = a[k];
    if (!v || v.none) {
      console.log(`${k}: none`);
      continue;
    }
    console.log(`${k}: ${v.business} [${v.kindOfPlace}] total ${v.score.total} fit ${v.score.fitToYou}`);
    for (const w of v.whyThisForYou) console.log(`   - ${w.line} | ${w.sourceUrl} | ${w.readAt}`);
    if (v.tradeOff) console.log(`   trade: ${v.tradeOff}`);
    if (v.confirmFirst) console.log(`   confirm: ${v.confirmFirst.map((c: any) => c.line).join(" / ")}`);
  }
  if (a.closeCall) console.log("closeCall yes");
}
