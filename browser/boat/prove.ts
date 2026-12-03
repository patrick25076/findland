// Proof for task b3: node --env-file-if-exists=.env.local --import tsx browser/boat/prove.ts [count] [waitForViewerMs]
// Fills the live demo form on boat machines with fake bookings, prints times, then shows no machine is left.
import os from "node:os";
import path from "node:path";
import { BookingSchema } from "@/contracts/booking";
import { fillFormOnBoat } from "./driver";
import { getBoat } from "./machines";

const count = Number(process.argv[2] ?? 3);
const waitForViewerMs = Number(process.argv[3] ?? 0);
const outRoot = path.join(os.tmpdir(), "boat-proof");
const now = new Date().toISOString();
const run = Date.now().toString(36);

const guests = [
  { guestName: "Aino Test", what: "Leaking pipe under the kitchen sink", when: "2026-12-04T09:00:00+02:00", partySize: 1 },
  { guestName: "Mikko Test", what: "Blocked drain in the bathroom", when: "2026-12-05T13:30:00+02:00", partySize: 2 },
  { guestName: "Sanna Test", what: "Radiator valve drips", when: "2026-12-07T08:15:00+02:00", partySize: 1 },
];

async function main() {
  let ok = 0;
  for (let i = 0; i < count; i++) {
    const booking = BookingSchema.parse({
      id: `bk-b3-${run}-${i + 1}`,
      doorId: "door-koski-plumbing",
      request: { doorId: "door-koski-plumbing", ...guests[i % guests.length] },
      status: "requested",
      createdAt: now,
      updatedAt: now,
    });
    const res = await fillFormOnBoat({
      booking,
      outDir: path.join(outRoot, booking.id),
      waitForViewerMs,
      // The address carries a token: print the host only, hand the full address to whoever shows it.
      onLive: (liveUrl) => console.log(`live view ready on ${new URL(liveUrl).host}`),
    });
    const said = (res.receivedText ?? "").replace(/\s+/g, " ");
    const right = res.status === "done" && said.includes(booking.request.guestName) && said.includes("Sent by an AI assistant");
    if (right) ok++;
    console.log(
      `${i + 1}. ${booking.id} ${res.status}${res.reason ? ` (${res.reason})` : ""} ${res.ms}ms submitted=${res.submitted} values on the receiving page: ${right ? "right" : "no"}`,
    );
    console.log(`   files: ${JSON.stringify(res.files)}`);
  }

  const left = await getBoat().list();
  console.log(`${ok}/${count} fills done. boat machines left: ${left.length} ${JSON.stringify(left)}`);
  return ok === count && left.length === 0;
}

main().then(
  (good) => process.exit(good ? 0 : 1),
  (err) => {
    console.error(err);
    process.exit(1);
  },
);
