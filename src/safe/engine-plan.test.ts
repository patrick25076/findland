// Run: pnpm dlx tsx --test src/safe/engine-plan.test.ts
// The plan's booking link: engine1's bookUrl first, the older evidence as the fallback. And the next step
// points to check_availability when book1 can read the operator's calendar.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Door } from "@/contracts/door";
import { operatorFor } from "@/availability/operators";
import { engineView } from "@/engines/engines";
import { makePlan, planFor } from "./plan";

const readAt = "2026-12-03T08:00:00.000Z";
const door = (id: string, extra: Partial<Door> = {}): Door => ({
  id,
  name: "Some Operator",
  town: "Rovaniemi",
  website: "https://some-operator.example",
  offers: [],
  bookingMethod: "online",
  status: "unclaimed",
  facts: [{ about: "bookingMethod", value: "online: Book now", sourceUrl: "https://some-operator.example/book", readAt }],
  ...extra,
});
const req = (doorId: string) => ({ doorId, what: "Husky safari", when: "2026-12-05T11:00", partySize: 2, guestName: "Anna" });

test("the engine file's bookUrl is the first choice for the booking link, with its system, source and time", () => {
  // An operator with a booking address in the engine file and no calendar book1 can read (Babahusky, used before,
  // is now read live by book1, so its next step is check_availability).
  const id = "door-reindeerjourney-fi";
  const engine = engineView(id);
  assert.ok(engine.bookUrl?.startsWith("https://"), "engine1 has a booking address for this operator");
  assert.equal(operatorFor(id), null, "book1 cannot read this operator's calendar");
  const plan = planFor(door(id));
  assert.equal(plan.bookingLink?.url, engine.bookUrl);
  assert.equal(plan.bookingLink?.source, engine.bookingEngineDetail?.source);
  assert.equal(plan.bookingLink?.readAt, engine.bookingEngineDetail?.readAt);
  assert.equal(plan.bookingEngine, engine.bookingEngine);
  assert.equal(plan.liveCheck, false);
  assert.match(makePlan(door(id), req(id)).nextStep, new RegExp(`^Open ${engine.bookUrl!.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} and book`));
});

test("an operator the engine file does not know keeps the old fallback", () => {
  const plan = planFor(door("door-not-in-any-file-example"));
  assert.equal(plan.bookingLink?.url, "https://some-operator.example/book");
  assert.equal(plan.bookingEngine, undefined);
});

test("an operator whose calendar book1 can read: the next step is check_availability, with the exact arguments", () => {
  const id = "door-beyondarctic-com";
  assert.ok(operatorFor(id), "book1 has this operator");
  const plan = makePlan(door(id), req(id));
  assert.equal(plan.liveCheck, true);
  assert.match(plan.nextStep, /^Call check_availability with businessId "door-beyondarctic-com", date "2026-12-05", people 2 and offer "Husky safari"/);
  assert.match(plan.nextStep, /If the check cannot be read, open https?:\/\//);
  assert.match(plan.availability, /has a live check: call check_availability/);
  assert.doesNotMatch(JSON.stringify(plan), /we (called|asked|contacted)|sent_to_owner/i);
});
