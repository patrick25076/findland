// Task tm2, part 2: from the measured copies, write what both copies say for each door.
// Run: pnpm dlx tsx scripts/time-machine/steady.ts <measure.json from measure.ts>
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { DoorSchema } from "@/contracts/door";
import type { Steady } from "@/contracts/steady";
import { matchedIn, steadyFrom, type Copy, type Matches } from "@/keenable/time-machine/steady";

type Row = { id: string; versions: string[]; oldest?: Copy; newest?: Copy };
const rows = JSON.parse(readFileSync(process.argv[2], "utf8")) as Row[];
const town = JSON.parse(readFileSync("data/towns/rovaniemi.json", "utf8")) as { doors: unknown[] };
const doors = new Map(town.doors.map((d) => DoorSchema.parse(d)).map((d) => [d.id, d]));

const steady: Record<string, Steady> = {};
const copies: Record<string, { url: string; oldest: Copy; newest: Copy }> = {};
const matches: Matches = {};
for (const r of rows) {
  const door = doors.get(r.id);
  if (!door || !r.oldest || !r.newest) continue;
  const s = steadyFrom(door, r.oldest, r.newest, r.versions.length);
  if (!s) continue;
  steady[r.id] = s;
  copies[r.id] = { url: s.url, oldest: r.oldest, newest: r.newest };
  const found = (c: Copy) => ({ acquiredAt: c.acquiredAt, found: matchedIn(c.text, s.phone, s.offers) });
  matches[r.id] = { url: s.url, oldest: found(r.oldest), newest: found(r.newest) };
}
writeFileSync("data/time-machine/rovaniemi-steady.json", JSON.stringify(steady, null, 1) + "\n");
// The full copies are the businesses' own text: kept on this machine only (gitignored), never published.
mkdirSync("data/time-machine/private", { recursive: true });
writeFileSync("data/time-machine/private/rovaniemi-copies.json", JSON.stringify(copies) + "\n");
writeFileSync("data/time-machine/rovaniemi-matches.json", JSON.stringify(matches, null, 1) + "\n");
const all = Object.values(steady);
console.log(`doors ${rows.length}, read ${rows.filter((r) => r.oldest && r.newest).length}, steady ${all.length}`);
console.log(
  `phone ${all.filter((s) => s.phone).length}, offers ${all.filter((s) => s.offers.length).length}, both ${all.filter((s) => s.phone && s.offers.length).length}`,
);
for (const [id, s] of Object.entries(steady)) console.log(`${id}: ${s.line}`);
