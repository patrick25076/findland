// Run every step for one or more Lapland towns, one after another, and write data/towns/<key>.merged.json.
// Run: node scripts/lapland/pipeline.mjs tornio kemijarvi
// Steps per town: company register, OpenStreetMap read and doors, operator search and site read, booking-engine
// scan, build. A step whose output already exists is skipped, so a rerun continues where it stopped.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";

const TSX = "./node_modules/.bin/tsx";
const run = (args) => {
  const r = spawnSync(TSX, args, { stdio: "inherit", env: process.env, timeout: 25 * 60_000 });
  return r.status === 0;
};
const has = (dir, prefix) => existsSync(dir) && readdirSync(dir).some((f) => f.startsWith(prefix));

for (const key of process.argv.slice(2)) {
  console.log(`\n===== ${key} =====`);
  if (!has("data/prh", `${key}-prh-`)) run(["scripts/lapland/prh.ts", key]);
  if (!has("data/osm", `${key}-osm-`)) run(["scripts/lapland/fetch-osm.ts", key]);
  if (!existsSync(`data/lapland/${key}.osm.json`) && has("data/osm", `${key}-osm-`)) run(["scripts/town/osm.ts", key]);
  if (!existsSync(`data/lapland/${key}.sites.json`)) run(["--env-file-if-exists=.env.local", "scripts/lapland/operators.ts", key]);
  if (!existsSync(`data/towns/${key}.engines.json`)) {
    run(["scripts/lapland/build.ts", key]);
    run(["scripts/engines/scan.ts", "--town", key, "--max", "150"]);
  }
  run(["scripts/lapland/build.ts", key]);
  console.log(`===== ${key} done =====`);
}
process.exit(0);
