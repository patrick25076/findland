import { writeFileSync } from "node:fs";
import { BASELINE_CASES, runCase } from "./baseline-cases";

async function main() {
  const out = [];
  for (const c of BASELINE_CASES) out.push({ ...c, results: await runCase(c) });
  writeFileSync("src/lapland/rovaniemi-baseline.json", JSON.stringify(out, null, 1));
  console.log(out.map((o) => `${o.query}: ${o.results.length}`).join("\n"));
}
void main();
