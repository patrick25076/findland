// Run: pnpm dlx tsx --test src/tags/filter.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { filteredFind } from "@/tags/find-filter";
import { filtersFromQuery } from "@/tags/filter";

test("a kind of place in the guest's words is strict, an activity is soft", () => {
  assert.deepEqual(filtersFromQuery("restaurant with reindeer near the centre"), { activity: "restaurant", strictPlace: true });
  assert.deepEqual(filtersFromQuery("husky safari"), { activity: "husky" });
  assert.deepEqual(filtersFromQuery("reindeer farm with a restaurant"), { activity: "reindeer" });
  assert.deepEqual(filtersFromQuery("plumber leaking pipe"), {});
});

test("free, indoor, children, pickup and price are read from plain words only", () => {
  assert.deepEqual(filtersFromQuery("free outdoor activity"), { freeOnly: true, setting: "outdoor" });
  assert.equal(filtersFromQuery("tour with free cancellation").freeOnly, undefined);
  assert.deepEqual(filtersFromQuery("husky safari with hotel pickup for a 4 year old"), { activity: "husky", childAge: 4, pickupIncluded: true });
  assert.equal(filtersFromQuery("northern lights tour under 100 euros").maxPriceEur, 100);
});

test("a business with no tags is never dropped or marked by a soft activity (the demo husky farm)", async () => {
  const f = filteredFind({ query: "husky safari" });
  const demo = { door: { id: "door-demo-husky" } };
  assert.deepEqual(f.keep([demo]), [demo]);
  assert.deepEqual(f.view("door-demo-husky"), {});
  assert.deepEqual(await f.report(1), {});
});

test("a business with no tags is left out of a strict search and marked in a soft one", () => {
  const strict = filteredFind({ query: "free things to do" });
  assert.deepEqual(strict.keep([{ door: { id: "door-unknown" } }]), []);
  const softer = filteredFind({ query: "husky safari with hotel pickup" });
  assert.equal(softer.keep([{ door: { id: "door-unknown" } }]).length, 1);
  assert.equal(softer.view("door-unknown").matchesFilters, "not stated");
});
