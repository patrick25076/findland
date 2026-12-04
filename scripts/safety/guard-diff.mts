// Shows what guardAnswer changes in saved tool answers, so honest text is seen to pass untouched.
// Run: pnpm dlx tsx scripts/safety/guard-diff.mts <folder with one saved JSON-RPC answer per file>
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { guardAnswer } from "../../src/safety/untrusted";

const dir = process.argv[2];
if (!dir) throw new Error("give the folder with saved answers");

function strings(o: unknown, path: string, into: Map<string, string>): Map<string, string> {
  if (typeof o === "string") into.set(path, o);
  else if (Array.isArray(o)) o.forEach((x, i) => strings(x, `${path}[${i}]`, into));
  else if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) strings(v, path ? `${path}.${k}` : k, into);
  return into;
}

let total = 0;
let changed = 0;
for (const file of readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
  let answer: object;
  try {
    answer = JSON.parse(readFileSync(join(dir, file), "utf8")).result.structuredContent;
  } catch {
    console.log(`${file}: no structured answer`);
    continue;
  }
  if (!answer) {
    console.log(`${file}: no structured answer`);
    continue;
  }
  const before = strings(answer, "", new Map());
  const started = performance.now();
  const after = strings(guardAnswer(answer), "", new Map());
  const ms = (performance.now() - started).toFixed(1);
  let here = 0;
  for (const [path, was] of before) {
    total++;
    const now = after.get(path);
    if (now === was) continue;
    changed++;
    here++;
    if (here <= 12) console.log(`  ${file} ${path}\n    was: ${JSON.stringify(was.slice(0, 220))}\n    now: ${JSON.stringify((now ?? "(dropped)").slice(0, 220))}`);
  }
  console.log(`${file}: ${before.size} texts, ${here} changed, ${ms} ms`);
}
console.log(`TOTAL ${total} texts, ${changed} changed`);
