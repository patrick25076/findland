// Proof for task cu1. Needs the form filler running (browser/README.md).
// Sends three bookings for a test door that takes requests by web form, then checks for each one: under
// 10 seconds, the receiving page shows the booking's values, both screenshots exist, the video decodes.
// It also checks that a second send of the same booking does not submit the form again.
import { execFileSync } from "node:child_process";
import type { Booking } from "@/contracts/booking";
import type { Door } from "@/contracts/door";
import { formValues } from "@/owner-channel/form/booking-fields";
import { FillResultSchema } from "@/owner-channel/form/fill-result";
import { FormOwnerChannel } from "@/owner-channel/form/form-channel";

const BASE = (process.env.BROWSER_AGENT_URL ?? "http://localhost:8788").replace(/\/+$/, "");
const LIMIT_MS = 10_000;
const DOOR: Door = {
  id: "form-test-cu1",
  name: "Koski Plumbing",
  town: "Rovaniemi",
  offers: [{ name: "Leak repair" }],
  bookingMethod: "form",
  status: "claimed",
  facts: [],
};
const REQUESTS = [
  { what: "Fix a leaking pipe under the kitchen sink", when: "2026-12-04T09:00:00+02:00", partySize: 1, guestName: "Anna Virtanen" },
  { what: "Blocked drain in the shower", when: "2026-12-05T13:30:00+02:00", partySize: 1, guestName: "Mikko Laine" },
  { what: "Check the radiators in a small shop", when: "2026-12-08T08:15:00+02:00", partySize: 2, guestName: "Sari Korhonen" },
];

function videoSeconds(url: string): number {
  const out = execFileSync("ffprobe", ["-v", "error", "-count_frames", "-select_streams", "v:0", "-show_entries", "stream=nb_read_frames", "-of", "csv=p=0", url], {
    encoding: "utf8",
    timeout: 30_000,
  });
  return Number(out.trim()) / 25;
}

async function main() {
  const run = Date.now();
  const sent: string[] = [];
  const channel = new FormOwnerChannel({ send: async () => ({ ref: "FELL BACK to the confirm page" }) }, BASE);
  let failed = 0;

  for (const [i, request] of REQUESTS.entries()) {
    const now = new Date().toISOString();
    const booking: Booking = {
      id: `cu1-proof-${run}-${i + 1}`,
      doorId: DOOR.id,
      request: { doorId: DOOR.id, ...request },
      status: "requested",
      createdAt: now,
      updatedAt: now,
    };
    const started = performance.now();
    const { ref } = await channel.send(DOOR, booking);
    const ms = Math.round(performance.now() - started);
    const result = FillResultSchema.parse(await (await fetch(`${BASE}/jobs/${booking.id}`)).json());

    const want = formValues(booking);
    const missing = Object.entries(want).filter(([, v]) => !result.receivedText?.includes(v)).map(([k]) => k);
    const shots = await Promise.all(
      [result.files?.before, result.files?.after].map(async (u) => (u ? (await fetch(u)).ok : false)),
    );
    let seconds = 0;
    try {
      seconds = result.files?.video ? videoSeconds(result.files.video) : 0;
    } catch {
      seconds = 0;
    }
    const ok = ref.startsWith("form ") && result.status === "done" && ms < LIMIT_MS && !missing.length && shots.every(Boolean) && seconds > 1;
    if (!ok) failed += 1;
    else sent.push(booking.id);
    console.log(
      `${ok ? "PASS" : "FAIL"} ${booking.id} ${ms}ms status=${result.status} planner=${result.planner} ` +
        `values=${missing.length ? `missing ${missing.join(",")}` : "all 6 on the receiving page"} ` +
        `screenshots=${shots.filter(Boolean).length}/2 video=${seconds.toFixed(1)}s${result.reason ? ` reason=${result.reason}` : ""}`,
    );
    console.log(`     ${result.files?.after}\n     ${result.files?.video}`);
  }

  const headers = process.env.BROWSER_AGENT_TOKEN ? { Authorization: `Bearer ${process.env.BROWSER_AGENT_TOKEN}` } : undefined;
  if (sent[0]) {
    const again = await fetch(`${BASE}/fill`, { method: "POST", headers, body: JSON.stringify({ bookingId: sent[0], wait: true }) });
    const r = FillResultSchema.parse(await again.json());
    const first = FillResultSchema.parse(await (await fetch(`${BASE}/jobs/${sent[0]}`)).json());
    const same = r.ms === first.ms && r.submitted;
    if (!same) failed += 1;
    console.log(`${same ? "PASS" : "FAIL"} sending ${sent[0]} again returns the first result, no second submit`);
  }

  // Two requests for one new booking at the same moment must share one fill (same run, same duration).
  const twinId = `cu1-proof-${run}-twin`;
  const at = new Date().toISOString();
  const twin = JSON.stringify({
    bookingId: twinId,
    wait: true,
    door: DOOR,
    booking: { id: twinId, doorId: DOOR.id, request: { doorId: DOOR.id, ...REQUESTS[0] }, status: "requested", createdAt: at, updatedAt: at },
  });
  const [a, b] = await Promise.all(
    [1, 2].map(async () => FillResultSchema.parse(await (await fetch(`${BASE}/fill`, { method: "POST", headers, body: twin })).json())),
  );
  const one = a.status === "done" && b.status === "done" && a.ms === b.ms;
  if (!one) failed += 1;
  console.log(`${one ? "PASS" : "FAIL"} two requests at once for ${twinId} gave one fill (${a.ms}ms and ${b.ms}ms)`);

  const off = await fetch(`${BASE}/fill`, {
    method: "POST",
    headers,
    body: JSON.stringify({ bookingId: `cu1-proof-${run}-phone`, wait: true, door: { ...DOOR, bookingMethod: "phone" }, booking: {
      id: `cu1-proof-${run}-phone`, doorId: DOOR.id, request: { doorId: DOOR.id, ...REQUESTS[0] }, status: "requested",
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    } }),
  });
  if (off.status !== 409) failed += 1;
  console.log(`${off.status === 409 ? "PASS" : "FAIL"} a door that does not take web form requests is refused (HTTP ${off.status})`);

  if (failed) throw new Error(`${failed} check(s) failed`);
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err);
    process.exit(1);
  },
);
