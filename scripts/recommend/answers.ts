// Run: pnpm dlx tsx scripts/recommend/answers.ts [full]
// Ten traveller profiles times five needs. Prints one line per answer, and with "full" the whole answer.
// No calendar is read here (no dates are sent), so no operator's site is touched by this script.
import { recommend } from "@/recommend/recommend";
import type { Traveller } from "@/recommend/traveller";

export const PROFILES: { name: string; traveller: Traveller }[] = [
  { name: "family with a 4 year old, no car, mid budget", traveller: { adults: 2, children: [4], budget: "mid", hasCar: false } },
  { name: "couple, high budget, photography", traveller: { adults: 2, budget: "high", interests: ["photography"], pace: "relaxed" } },
  { name: "solo backpacker, low budget", traveller: { adults: 1, budget: "low", hasCar: false } },
  { name: "four friends, active, at most 150 euro each", traveller: { adults: 4, budget: 150, pace: "active" } },
  { name: "grandparents with children of 9 and 12, relaxed, cold is a worry", traveller: { adults: 2, children: [9, 12], pace: "relaxed", avoid: ["cold for long"] } },
  { name: "couple who avoid crowds and early starts, with a car", traveller: { adults: 2, hasCar: true, avoid: ["crowds", "early starts"], budget: "mid" } },
  { name: "family of five with a baby of 1, low budget", traveller: { adults: 2, children: [1, 6, 8], budget: "low", hasCar: false } },
  { name: "German speaking couple, mid budget", traveller: { adults: 2, languages: ["German"], budget: "mid" } },
  { name: "traveller who avoids animals", traveller: { adults: 2, avoid: ["animals"], budget: "mid" } },
  { name: "group of ten colleagues, no car", traveller: { adults: 10, hasCar: false, budget: "mid" } },
];
export const NEEDS = ["husky safari", "northern lights tour", "reindeer sleigh ride", "snowmobile safari", "sauna"];

// The parts of a recommend answer printed here. A thin answer has none of the picks.
type Pick = { tour: { title: string }; business: string; pricePerAdultEur: number | null; score: { total: number }; kindOfTour: string; whyThisForYou: { line: string }[] };
type Answer = {
  best?: Pick;
  cheaper?: Partial<Pick>;
  different?: Pick;
  skip?: { what: string; why: string }[];
  closeCall?: string;
  compared?: { tours: number; leftOutByFacts: number };
};

async function main() {
  const full = process.argv.includes("full");
  let n = 0;
  for (const p of PROFILES) {
    for (const need of NEEDS) {
      const a = (await recommend({ need, traveller: p.traveller }, { seed: () => `2026-12-04|${p.name}` })) as Answer;
      n++;
      if (full) console.log(`\n### ${n}. ${need} for: ${p.name}\n${JSON.stringify(a, null, 1)}`);
      else
        console.log(
          `${String(n).padStart(2)}. ${need} | ${p.name}\n    best: ${a.best ? `${a.best.tour.title} (${a.best.business}) €${a.best.pricePerAdultEur} score ${a.best.score.total}` : "NONE"}` +
            `\n    cheaper: ${a.cheaper?.tour ? `${a.cheaper.tour.title} (${a.cheaper.business}) €${a.cheaper.pricePerAdultEur}` : "none"}` +
            `\n    different: ${a.different ? `${a.different.kindOfTour}: ${a.different.tour.title} (${a.different.business})` : "none"}` +
            `\n    why: ${(a.best?.whyThisForYou ?? []).map((w: { line: string }) => w.line).join(" | ")}` +
            `\n    skip: ${(a.skip ?? []).map((s: { what: string; why: string }) => `${s.what}: ${s.why}`).join(" | ").slice(0, 300)}` +
            `\n    close: ${a.closeCall ? "yes" : "no"} | left out by facts: ${a.compared?.leftOutByFacts ?? "-"} of ${a.compared?.tours ?? "-"}`,
        );
    }
  }
}
void main();
