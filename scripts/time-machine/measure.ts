// Task tm2, part 1: what Keenable Time Machine holds for the home pages of the town's doors.
// Run: USE_REAL_KEENABLE=1 pnpm dlx tsx --env-file=.env.local scripts/time-machine/measure.ts <out.json>
// Listing copies is free. Reading one copy costs $0.004; only doors with 3 or more copies are read (2 reads each).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { DoorSchema } from "@/contracts/door";
import { timeMachine } from "@/keenable/time-machine/time-machine";

const out = process.argv[2] ?? "time-machine-measure.json";
const town = JSON.parse(readFileSync("data/towns/rovaniemi.json", "utf8")) as { doors: unknown[] };
const doors = town.doors.map((d) => DoorSchema.parse(d));
const tm = timeMachine();

type Row = {
  id: string;
  name: string;
  website?: string;
  versions: string[];
  error?: string;
  oldest?: { acquiredAt: string; text: string };
  newest?: { acquiredAt: string; text: string };
};

// A rerun keeps the rows that already have both copies, so a 429 costs only the rows it hit.
const done = new Map<string, Row>(
  existsSync(out) ? (JSON.parse(readFileSync(out, "utf8")) as Row[]).filter((r) => !r.error).map((r) => [r.id, r]) : [],
);

async function measure(door: (typeof doors)[number]): Promise<Row> {
  const kept = done.get(door.id);
  if (kept) return kept;
  const row: Row = { id: door.id, name: door.name, website: door.website, versions: [] };
  if (!door.website) return row;
  try {
    row.versions = await tm.versions(door.website);
    if (row.versions.length >= 3) {
      const [o] = await tm.read([door.website], row.versions[row.versions.length - 1], 20000);
      const [n] = await tm.read([door.website], row.versions[0], 20000);
      if (o) row.oldest = { acquiredAt: o.acquiredAt, text: o.text };
      if (n) row.newest = { acquiredAt: n.acquiredAt, text: n.text };
    }
  } catch (e) {
    row.error = String(e);
  }
  return row;
}

async function main() {
  console.log(`time machine: ${tm.constructor.name}, ${doors.length} doors`);
  const rows: Row[] = [];
  for (let i = 0; i < doors.length; i += 2) {
    rows.push(...(await Promise.all(doors.slice(i, i + 2).map(measure))));
    await new Promise((r) => setTimeout(r, 400));
  }
  writeFileSync(out, JSON.stringify(rows, null, 1));
  const n = (f: (r: Row) => boolean) => rows.filter(f).length;
  console.log(`with website ${n((r) => !!r.website)}, errors ${n((r) => !!r.error)}`);
  console.log(
    `0 copies ${n((r) => r.versions.length === 0)}, 1 copy ${n((r) => r.versions.length === 1)}, 2+ ${n((r) => r.versions.length >= 2)}, 3+ ${n((r) => r.versions.length >= 3)}`,
  );
  console.log(`read both copies ${n((r) => !!r.oldest && !!r.newest)}`);
}
main();
