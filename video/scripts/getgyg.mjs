// node --env-file=<env file> scripts/getgyg.mjs [runId|last]
// Saves a real run's state and masked step pictures to private/gyg/ (not committed). Prints step lines only. Never prints the key.
import fs from "node:fs";
import path from "node:path";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const key = process.env.STAGE_KEY;
if (!key) throw new Error("STAGE_KEY not in the environment");
const id = process.argv[2] ?? "last";
const keyParam = process.argv[3] ? `&key=${process.argv[3]}` : "";
const dir = path.join(root, "private", "gyg", process.argv[3] ?? id);
fs.mkdirSync(dir, { recursive: true });
const get = async (url) => {
  const t0 = Date.now();
  const r = await fetch(url, { headers: { "x-stage-key": key }, signal: AbortSignal.timeout(30000) });
  console.log(`[findland] GET ${new URL(url).pathname} ${r.status} ${Date.now() - t0} ms`);
  return r;
};
const r = await get(`https://findland.app/api/act/state?id=${encodeURIComponent(id)}${keyParam}`);
const j = await r.json();
fs.writeFileSync(path.join(dir, "state.json"), JSON.stringify(j));
const run = j.run;
if (!run) { console.log("no run:", JSON.stringify(j).slice(0, 200)); process.exit(1); }
console.log(run.runId, run.status, run.business, run.tour, run.date, run.people, run.startedAt);
let n = 0;
for (const s of run.steps ?? []) {
  let file = "";
  if (s.screenshotUrl) {
    const p = await get(s.screenshotUrl);
    if (p.ok) { file = `step-${n}.jpg`; fs.writeFileSync(path.join(dir, file), Buffer.from(await p.arrayBuffer())); }
  }
  console.log(n++, s.atSecond, s.text, file);
}
for (const name of ["latest", "confirmation"]) {
  const p = await get(`https://findland.app/api/act/shot?id=${run.runId}&name=${name}`);
  if (p.ok) fs.writeFileSync(path.join(dir, `${name}.jpg`), Buffer.from(await p.arrayBuffer()));
}
