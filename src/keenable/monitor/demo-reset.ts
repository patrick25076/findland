import { DoorSchema, type Door, type DoorLimits } from "@/contracts/door";
import { creem } from "@/creem/creem-api";
import { creemWallet } from "@/creem/instance";
import { createBookingFlow, FlowError } from "@/flow/booking-flow";
import { AURORA_DOOR_ID, auroraDoor } from "@/demo-aurora/door";
import { buildHuskyDoor, clearHuskyInbox } from "@/demo-husky/build";
import { HUSKY_DOOR_ID } from "@/demo-husky/farm";
import { DEMO_DOOR_ID } from "@/keenable/monitor/demo-price";
import { buildDemoDoor, DEMO_LABEL, readDemoDoor } from "@/keenable/monitor/refresh";
import { DEMO_FORM_DOOR_ID, demoFormDoor } from "@/owner-channel/form/demo-form-door";
import { creditsFor, feeFor, withFee } from "@/pricing/fee";
import { getServices, isReal } from "@/services";

export const DEMO_LIMITS: DoorLimits = {
  maxPartySize: 8,
  days: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
  fromHour: 7,
  toHour: 24,
};

const OPEN = new Set(["requested", "sent_to_owner", "counter_offer", "confirmed", "in_window"]);

export type DemoReset = {
  doorId: string;
  name: string;
  status: Door["status"];
  credits: number;
  held: number;
  creditsPerBooking: number;
  cancelledBookings: number;
};

type FakeTopUp = { topUp(doorId: string, credits: number): Promise<void> };

/**
 * Puts the demo business in a known state: claimed, limits set, no open bookings, and exactly `credits`
 * in its wallet. 0 empties the wallet, so the next request is refused. Only ever touches the demo door.
 */
export const DEMO_DOOR_IDS = [DEMO_DOOR_ID, DEMO_FORM_DOOR_ID, AURORA_DOOR_ID, HUSKY_DOOR_ID] as const;
export type DemoDoorId = (typeof DEMO_DOOR_IDS)[number];

export async function resetDemoDoor(origin: string, credits: number, doorId: DemoDoorId = DEMO_DOOR_ID): Promise<DemoReset> {
  const { store, wallet, channel, reader } = getServices();

  let door: Door;
  if (doorId === DEMO_FORM_DOOR_ID) {
    // The form door is fixed data, written again on every reset: web form only, form switched on.
    door = DoorSchema.parse(demoFormDoor());
  } else if (doorId === HUSKY_DOOR_ID) {
    // Built by the door builder from the farm's own page, then claimed. Every reset puts it back on "reach by: call".
    const built = await buildHuskyDoor();
    door = built.door;
    await clearHuskyInbox();
    await store.log({
      kind: "door",
      doorId,
      text:
        built.readBy === "keenable"
          ? `${door.name}: profile built by Keenable from ${door.website}, ${door.offers.length} offers`
          : `${door.name}: Keenable could not read ${door.website}, profile written from the page's own texts`,
    });
  } else if (doorId === AURORA_DOOR_ID) {
    // Fixed data too, the same list its page shows. Every reset puts it back on "reach by: call".
    door = DoorSchema.parse(auroraDoor());
  } else {
    const stored = await store.getDoor(doorId);
    if (stored) {
      // The page is read again, so an offer added to it is on the door after one reset. Page not readable: keep the door.
      const page = await readDemoDoor(origin).catch(() => null);
      door = page?.offers.length ? { ...stored, offers: page.offers, hours: page.hours, facts: page.facts } : stored;
    } else {
      door = await buildDemoDoor(origin);
    }
    if (door.status === "unclaimed") door = withFee(door, feeFor(door));
    const name = /demo business/i.test(door.name) ? door.name : `${door.name} (${DEMO_LABEL})`;
    door = DoorSchema.parse({ ...door, name, status: "claimed", limits: DEMO_LIMITS, reachBy: door.reachBy ?? "link" });
  }
  await store.saveDoor(door);

  // Open bookings would hold credits or charge later, and the number would drift.
  const flow = createBookingFlow({ store, wallet, channel, reader });
  let cancelledBookings = 0;
  for (const b of await store.listBookings(doorId)) {
    if (!OPEN.has(b.status)) continue;
    try {
      await flow.cancel(b.id);
      cancelledBookings += 1;
    } catch (e) {
      // Its window ended or the owner answered meanwhile: it is final now, which is all the reset needs.
      if (!(e instanceof FlowError && e.code === "bad_state")) throw e;
    }
  }

  const now = (await wallet.balance(doorId)).credits;
  const diff = credits - now;
  if (diff !== 0) {
    if (isReal("wallet")) {
      const { accountId } = await creemWallet.accountIds(doorId);
      const key = `demo-reset-${doorId}-${Date.now()}`;
      await creem("POST", `/v1/customer-credits/accounts/${accountId}/${diff > 0 ? "credit" : "debit"}`, {
        amount: String(Math.abs(diff)),
        reference: key,
        idempotency_key: key,
      });
    } else {
      await (wallet as unknown as FakeTopUp).topUp(doorId, diff);
    }
  }

  // Reading the balance pauses the door when the wallet cannot cover a booking, and opens it when it can.
  const after = await wallet.balance(doorId);
  await store.log({
    kind: "wallet",
    doorId,
    text: credits === 0 ? "Demo reset: wallet emptied" : `Demo reset: wallet set to ${after.credits} credits`,
  });
  // Written once more at the end: a service still running older code (it shares this store) drops the
  // fields it does not know when it opens or pauses the door. Only the status is taken from the store.
  const latest = await store.getDoor(doorId);
  const saved = DoorSchema.parse({ ...door, status: latest?.status ?? door.status });
  await store.saveDoor(saved);
  return {
    doorId,
    name: saved.name,
    status: saved.status,
    credits: after.credits,
    held: after.held,
    creditsPerBooking: creditsFor(saved),
    cancelledBookings,
  };
}
