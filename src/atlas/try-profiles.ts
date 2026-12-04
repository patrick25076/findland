// The five visitor profiles from tasks/atlas1.md, each run twice 15 seconds apart so the calendars that were
// not read in time for the first answer are in the second: pnpm dlx tsx src/atlas/try-profiles.ts <folder>
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { planWeekend, type PlanArgs } from "@/atlas/plan";

export const PROFILES: PlanArgs[] = [
  { arrival: "2026-12-04T19:00", departure: "2026-12-06T17:00", people: 2, interests: ["husky", "northern lights"], budget: "low" },
  { arrival: "2026-12-05T11:00", departure: "2026-12-07T14:00", people: 3, childAges: [4], interests: ["santa", "reindeer"], budget: "mid" },
  { arrival: "2026-12-04T20:00", departure: "2026-12-06T18:00", people: 4, interests: ["snowmobile", "husky", "sauna"], budget: "mid" },
  { arrival: "2026-12-05T09:00", departure: "2026-12-08T10:00", people: 1, interests: ["photography", "northern lights"], budget: "mid" },
  { arrival: "2026-12-05T16:00", departure: "2026-12-06T09:00", people: 2 },
];

async function main() {
  const folder = process.argv[2] ?? ".";
  for (const [i, input] of PROFILES.entries()) {
    const t0 = Date.now();
    await planWeekend(input);
    const first = Date.now() - t0;
    await new Promise((r) => setTimeout(r, 15_000));
    const t1 = Date.now();
    const out = await planWeekend(input);
    await writeFile(path.join(folder, `profile${i + 1}.json`), JSON.stringify({ input, firstMs: first, secondMs: Date.now() - t1, out }, null, 1));
    console.error(`profile ${i + 1}: first answer ${first} ms, second ${Date.now() - t1} ms`);
  }
}

if (process.argv[1]?.endsWith("try-profiles.ts")) main().then(() => process.exit(0));
