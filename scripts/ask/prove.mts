import { askBusiness } from "../../src/ask/ask-business";

// Eight real questions on four Rovaniemi businesses from the town file. Run twice: the second run is the cache.
const QUESTIONS: [string, string][] = [
  ["door-huskypoint-fi", "Is hotel pickup included?"],
  ["door-huskypoint-fi", "Can children under 5 come on the husky safari?"],
  ["door-huskypark-fi", "Do you open on 24 December?"],
  ["door-huskypark-fi", "Is hotel pickup included?"],
  ["door-sumasauna-com", "Are towels included?"],
  ["door-sumasauna-com", "Do you take groups of 12?"],
  ["door-wildaboutlapland-com", "Can children under 5 come?"],
  ["door-wildaboutlapland-com", "Do you take groups of 12?"],
];

const only = process.argv[2];
for (const [doorId, question] of QUESTIONS) {
  if (only && !doorId.includes(only)) continue;
  const a = await askBusiness({ doorId, question });
  if ("error" in a) {
    console.log(`\n${doorId} | ${question}\n  ERROR ${a.error}`);
    continue;
  }
  console.log(`\n${a.name} | ${question} | ${a.ms} ms${a.cached ? " (cache)" : ""}`);
  console.log(`  stated: ${a.stated}`);
  if (a.stated) console.log(`  answer: ${a.answer}\n  quote:  "${a.quote}"\n  source: ${a.sourceUrl}`);
  for (const o of a.alsoOn ?? []) console.log(`  also:   "${o.quote}" ${o.sourceUrl}`);
  if (!a.stated) console.log(`  line:   ${a.line}`);
  console.log(`  read:   ${a.pagesRead.join(" ")}`);
}
process.exit(0);
