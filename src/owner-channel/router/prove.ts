// Proof for task r1: the way each real door in a stored town would be reached, and why.
// Run: pnpm dlx tsx src/owner-channel/router/prove.ts data/towns/rovaniemi.json
import { readFileSync } from "node:fs";
import { DoorSchema, type Door } from "@/contracts/door";
import { chooseChannel, reachLine } from "./choose-channel";

const file = process.argv[2] ?? "data/towns/rovaniemi.json";
const raw = JSON.parse(readFileSync(file, "utf8")) as { doors: unknown[] };
const doors: Door[] = raw.doors.map((d) => DoorSchema.parse(d));

const shown = new Set<string>();
for (const door of doors) {
  const key = `${door.bookingMethod}/${door.phone ? "phone" : "no phone"}/${door.email ? "email" : "no email"}`;
  if (shown.has(key)) continue;
  shown.add(key);
  const claimed: Door = { ...door, status: "claimed" };
  console.log(`\n${door.name} (${door.website ?? "no site"}) takes bookings by ${door.bookingMethod}, ${door.phone ? "phone" : "no phone"}, ${door.email ? "email" : "no email"}`);
  console.log(`  as stored (${door.status}): ${reachLine(door)} | ${chooseChannel(door).reason}`);
  for (const [label, d, formOn] of [
    ["claimed, no choice", claimed, false],
    ["claimed, chose call", { ...claimed, reachBy: "call" }, false],
    ["claimed, form on", claimed, true],
  ] as const) {
    const c = chooseChannel(d, { formOn });
    console.log(`  ${label}: ${reachLine(d, { formOn })} | ${c.reason}${c.bookingLink ? ` | link ${c.bookingLink.url}` : ""}`);
  }
}

const count: Record<string, number> = {};
for (const door of doors) {
  const way = chooseChannel({ ...door, status: "claimed" }, { formOn: true }).way;
  count[way] = (count[way] ?? 0) + 1;
}
console.log(`\n${doors.length} real doors, if every owner claimed and switched the form on:`, count);
