// Run: pnpm dlx tsx --test src/time/helsinki.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { helsinkiOffset, withHelsinkiOffset } from "./helsinki";

test("winter is UTC+2, summer is UTC+3", () => {
  assert.equal(helsinkiOffset("2026-12-04T11:00"), "+02:00");
  assert.equal(helsinkiOffset("2027-06-12T10:00"), "+03:00");
});

test("the night the clocks change", () => {
  assert.equal(helsinkiOffset("2027-03-28T02:30"), "+02:00");
  assert.equal(helsinkiOffset("2027-03-28T05:00"), "+03:00");
  assert.equal(helsinkiOffset("2027-10-31T05:00"), "+02:00");
});

test("a typed time gets the offset; one with an offset is kept", () => {
  assert.equal(withHelsinkiOffset("2026-12-04T11:00"), "2026-12-04T11:00:00+02:00");
  assert.equal(withHelsinkiOffset("2027-07-01T09:30"), "2027-07-01T09:30:00+03:00");
  assert.equal(withHelsinkiOffset("2027-07-01T09:30:00+02:00"), "2027-07-01T09:30:00+02:00");
  assert.equal(withHelsinkiOffset("2027-07-01T06:30:00Z"), "2027-07-01T06:30:00Z");
});
