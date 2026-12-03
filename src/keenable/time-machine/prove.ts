// Proof for task t1: trust line, oldest and newest copy, claim check and receipt for real doors.
// Run: USE_REAL_KEENABLE=1 pnpm dlx tsx --env-file=.env.local src/keenable/time-machine/prove.ts [doorId ...]
import { readFileSync } from "node:fs";
import { DoorSchema } from "@/contracts/door";
import { MemoryRedis } from "@/store/redis-client";
import { claimContacts } from "@/keenable/time-machine/claim-check";
import { whatThePageSaid, recordReceipt } from "@/keenable/time-machine/receipt";
import { timeMachine } from "@/keenable/time-machine/time-machine";
import { trustForDoor } from "@/keenable/time-machine/trust";

const ids = process.argv.slice(2);
const pick = ids.length ? ids : ["door-reindeerjourney-fi", "door-lvipitkala-fi", "door-huskypark-fi"];
const town = JSON.parse(readFileSync("data/towns/rovaniemi.json", "utf8")) as { doors: unknown[] };
const doors = town.doors.map((d) => DoorSchema.parse(d)).filter((d) => pick.includes(d.id));
const tm = timeMachine();
const db = new MemoryRedis();
const short = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 220);

async function main() {
  console.log(`time machine: ${tm.constructor.name}`);
  for (const door of doors) {
    console.log(`\n=== ${door.name} (${door.website})`);
    const trust = await trustForDoor(door, tm);
    console.log(`trust line: ${trust?.line ?? "(none, fewer than 2 copies)"}`);
    if (trust) {
      const versions = await tm.versions(door.website!);
      const [oldest] = await tm.read([door.website!], trust.oldest);
      const [newest] = await tm.read([door.website!], versions[0]);
      console.log(`oldest ${oldest?.acquiredAt} (${oldest?.text.length} chars): ${short(oldest?.text ?? "")}`);
      console.log(`newest ${newest?.acquiredAt} (${newest?.text.length} chars): ${short(newest?.text ?? "")}`);
      console.log(`oldest and newest differ: ${oldest?.text !== newest?.text}`);
    }
    const claim = await claimContacts(door, new Date(), tm);
    const faked = { ...door, phone: "+358 40 999 9999", facts: door.facts.map((f) => (f.about === "phone" ? { ...f, value: "+358 40 999 9999" } : f)) };
    const fakedClaim = await claimContacts(faked, new Date(), tm);
    console.log(`same page with a phone swapped in today: claim code to +358 40 999 9999: ${fakedClaim.checks[0].allowed ? "yes" : "NO"}, ${fakedClaim.checks[0].why}`);
    for (const c of claim.checks) console.log(`claim code to ${c.contact}: ${c.allowed ? "yes" : "NO"}, ${c.why}`);
    const bookingId = `prove-${door.id}`;
    const factUrl = door.facts.find((f) => f.about === "offer")?.sourceUrl;
    const receipt = await recordReceipt(bookingId, [factUrl, door.website].filter((u): u is string => !!u), undefined, {
      tm,
      db,
    });
    const again = await recordReceipt(bookingId, [door.website!], "2025-02-01T00:00:00Z", { tm, db });
    console.log(`receipt: ${receipt ? `${receipt.url} as of ${receipt.acquiredAt}` : "(no copy)"} | retry kept it: ${again?.acquiredAt === receipt?.acquiredAt}`);
    const said = await whatThePageSaid(bookingId, { tm, db });
    console.log(`what your page said when this was booked: ${said ? `${said.text.length} chars: ${short(said.text)}` : "(none)"}`);
  }
}

main();
