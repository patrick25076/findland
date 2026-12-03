// Build every business of one town into doors and write data/towns/<town>.json.
// Run: pnpm town:build rovaniemi            (15 kinds, the full town)
//      pnpm town:build kemijarvi --small     (4 kinds, 8 doors, for a live run)
import { mkdirSync, writeFileSync } from "node:fs";
import { buildTown } from "@/town/build-town";
import { SMALL_TOWN_KINDS, TOWN_KINDS } from "@/town/kinds";
import { TownSchema, type TownDoor } from "@/town/town";

const args = process.argv.slice(2);
const townArg = args.find((a) => !a.startsWith("--"));
if (!townArg) {
  console.error("Usage: pnpm town:build <town> [--small]");
  process.exit(1);
}
const small = args.includes("--small");

async function main() {
  const doors: TownDoor[] = [];
  let centre = { lat: 0, lng: 0 };
  let town = townArg!;
  const t0 = performance.now();
  const events = buildTown(
    small
      ? { town, kinds: SMALL_TOWN_KINDS, perKind: 2, maxDoors: 8 }
      : { town, kinds: TOWN_KINDS, perKind: 7 },
  );
  for await (const e of events) {
    const s = ((performance.now() - t0) / 1000).toFixed(1).padStart(6);
    if (e.type === "start") {
      centre = e.centre;
      town = e.town;
      console.log(`${s}s START ${e.town}: ${e.sites} own sites to read`);
    } else if (e.type === "door") {
      doors.push(e.door);
      console.log(`${s}s DOOR  ${e.name} (${e.kind}) ${e.lat},${e.lng} ${e.door.placed} books by ${e.bookingMethod}`);
    } else if (e.type === "skip") {
      console.log(`${s}s SKIP  ${e.site}: ${e.reason}`);
    } else if (e.type === "done") {
      console.log(`${s}s DONE  ${e.doors} doors in ${e.seconds}s`);
    } else {
      console.error(`ERROR ${e.message}`);
      process.exit(1);
    }
  }

  const file = TownSchema.parse({ town, centre, builtAt: new Date().toISOString(), doors });
  mkdirSync("data/towns", { recursive: true });
  const path = `data/towns/${townArg!.toLowerCase()}.json`;
  writeFileSync(path, JSON.stringify(file, null, 2) + "\n");

  const count = (f: (d: TownDoor) => boolean) => doors.filter(f).length;
  console.log(`\nWrote ${path}`);
  console.log(`doors:                       ${doors.length}`);
  console.log(`with a phone:                ${count((d) => !!d.phone)}`);
  console.log(`with an email:               ${count((d) => !!d.email)}`);
  console.log(`with offers:                 ${count((d) => d.offers.length > 0)}`);
  console.log(`book only by phone/email/form: ${count((d) => ["phone", "email", "form"].includes(d.bookingMethod))}`);
  console.log(`  phone ${count((d) => d.bookingMethod === "phone")}, email ${count((d) => d.bookingMethod === "email")}, form ${count((d) => d.bookingMethod === "form")}, online ${count((d) => d.bookingMethod === "online")}, unknown ${count((d) => d.bookingMethod === "unknown")}`);
  console.log(`placed by address search:    ${count((d) => d.placed === "geocoded")}, near centre: ${count((d) => d.placed === "near-centre")}`);
}

main();
