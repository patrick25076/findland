// Drop doors whose website the current filter calls a reseller or directory, without rebuilding the town.
// Run: pnpm dlx tsx scripts/town/prune.ts rovaniemi
import { readFileSync, writeFileSync } from "node:fs";
import { isOwnSite } from "@/town/build-town";
import { TownSchema } from "@/town/town";

const path = `data/towns/${process.argv[2]}.json`;
const town = TownSchema.parse(JSON.parse(readFileSync(path, "utf8")));
const keep = town.doors.filter((d) => !d.website || isOwnSite(d.website));
for (const d of town.doors) if (!keep.includes(d)) console.log(`dropped ${d.name} (${d.website})`);
writeFileSync(path, JSON.stringify({ ...town, doors: keep }, null, 2) + "\n");
console.log(`${keep.length} doors kept of ${town.doors.length}`);
