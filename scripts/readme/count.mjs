// Prints every number in the README's "The numbers" block. Run: node scripts/readme/count.mjs
import { execSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const sh = (cmd) => execSync(cmd, { encoding: "utf8" }).trim();
const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
  );
const count = (files, pattern) =>
  files.reduce((n, f) => n + (readFileSync(f, "utf8").match(pattern) ?? []).length, 0);

console.log("commits on this branch:", sh("git rev-list --count HEAD"));
console.log("first commit (Finnish time):", sh("TZ=Europe/Helsinki git log --reverse --date=format-local:'%d %b %H:%M' --format=%ad").split("\n")[0]);
console.log("reverts:", sh("git log --oneline --grep=^Revert").split("\n").filter(Boolean).length);

const tasks = readdirSync("tasks").filter((f) => f.endsWith(".md") && f !== "README.md" && !f.startsWith("NOTE"));
const status = {};
for (const f of tasks) {
  const s = readFileSync(join("tasks", f), "utf8").match(/^status:\s*(\w+)/m)?.[1] ?? "none";
  status[s] = (status[s] ?? 0) + 1;
}
console.log("task files:", tasks.length, JSON.stringify(status));

const appTests = walk("src").filter((f) => f.endsWith(".test.ts"));
let ran = "";
try {
  ran = sh(`node --import tsx --test ${appTests.join(" ")} 2>&1 | grep -E "^# (pass|fail)" | tr "\n" " "`);
} catch {}
console.log("app tests:", appTests.length, "files, run now:", ran);
const pyTests = walk("mcp-server/tests").filter((f) => f.endsWith(".py"));
console.log("connector tests:", count(pyTests, /^\s*(async )?def test_/gm), "in", pyTests.filter((f) => /test_/.test(f)).length, "files");
console.log("contract files:", readdirSync("src/contracts").length);

const profiles = new Map();
for (const f of readdirSync("data/towns").filter((f) => f.endsWith(".json"))) {
  const doors = JSON.parse(readFileSync(join("data/towns", f), "utf8")).doors;
  if (!Array.isArray(doors)) continue;
  for (const item of doors) {
    const d = item.door ?? item;
    if (d?.id && Array.isArray(d.facts) && !profiles.has(d.id)) profiles.set(d.id, d);
  }
}
let facts = 0;
let sourced = 0;
for (const d of profiles.values()) {
  for (const f of d.facts) {
    facts += 1;
    if (f.sourceUrl) sourced += 1;
  }
}
console.log("profiles in data/towns:", profiles.size, "facts:", facts, "with a source link:", sourced);
console.log("comparison tables:", readdirSync("data/compare").length);

try {
  const res = await fetch("https://findland.app/live/state", { signal: AbortSignal.timeout(20_000) });
  const { funnel } = await res.json();
  console.log("live map:", funnel.words.headline, funnel.words.reach, funnel.words.email ?? "", funnel.words.found);
  const health = await (await fetch("https://findland.app/api/health", { signal: AbortSignal.timeout(20_000) })).json();
  console.log("health:", health.services.map((s) => `${s.service}=${s.mode}`).join(" "));
} catch (e) {
  console.log("live site not reachable:", e.message);
}
