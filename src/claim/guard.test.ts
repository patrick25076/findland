// Run: pnpm dlx tsx --test src/claim/guard.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { DoorSchema, type Door } from "@/contracts/door";
import { issueOwnershipCode, mayClaim } from "@/claim/guard";
import { MemoryRedis } from "@/store/redis-client";
import { RedisStore } from "@/store/redis-store";

const door = (id: string, more: Partial<Door> = {}): Door =>
  DoorSchema.parse({ id, name: id, town: "Rovaniemi", offers: [], bookingMethod: "phone", status: "unclaimed", facts: [], ...more });

const plumber = door("door-putkimiesrovaniemi-fi", { website: "https://putkimiesrovaniemi.fi", phone: "044 000 0000" });
const demo = door("door-demo-business", { website: "https://findland.app/demo-business" });
const book = () => new RedisStore(new MemoryRedis(), [], "memory");

test("a demo door is claimed with one press, by a person or by a test", async () => {
  assert.deepEqual(await mayClaim(demo, {}, book()), { ok: true, by: "demo" });
  assert.deepEqual(await mayClaim(demo, { automated: true }, book()), { ok: true, by: "demo" });
});

test("a real business's door is refused without a code", async () => {
  const codes = book();
  assert.equal((await mayClaim(plumber, {}, codes)).ok, false);
  assert.equal((await mayClaim(plumber, { code: "123456" }, codes)).ok, false);
});

test("a real business's door opens only with the code sent to its own contact, once", async () => {
  const codes = book();
  const { code, sendTo } = await issueOwnershipCode(plumber, codes);
  assert.equal(sendTo, "044 000 0000");
  const wrong = code === "000000" ? "000001" : "000000";
  assert.equal((await mayClaim(plumber, { code: wrong }, codes)).ok, false);
  assert.deepEqual(await mayClaim(plumber, { code }, codes), { ok: true, by: "code" });
  assert.equal((await mayClaim(plumber, { code }, codes)).ok, false, "a used code must not work twice");
});

test("a code for one door does not open another", async () => {
  const codes = book();
  const { code } = await issueOwnershipCode(plumber, codes);
  const other = door("door-huskypark-fi", { phone: "040 111 1111" });
  assert.equal((await mayClaim(other, { code }, codes)).ok, false);
});

test("five wrong codes lock the code", async () => {
  const codes = book();
  const { code } = await issueOwnershipCode(plumber, codes);
  const wrong = code === "000000" ? "000001" : "000000";
  for (let i = 0; i < 5; i++) await mayClaim(plumber, { code: wrong }, codes);
  assert.equal((await mayClaim(plumber, { code }, codes)).ok, false);
});

test("an automated run cannot claim a real business's door, even with a valid code", async () => {
  const codes = book();
  const { code } = await issueOwnershipCode(plumber, codes);
  const out = await mayClaim(plumber, { code, automated: true }, codes);
  assert.equal(out.ok, false);
  assert.match(out.ok ? "" : out.reason, /door-demo/);
});

test("no code is made for a door without a contact on its site, or for a demo door", async () => {
  await assert.rejects(issueOwnershipCode(door("door-nocontact-fi"), book()));
  await assert.rejects(issueOwnershipCode(demo, book()));
});
