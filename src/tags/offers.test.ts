// Run: pnpm dlx tsx --test src/tags/offers.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { compareFilter } from "@/tags/compare-filter";
import { filtersFromQuery, matchAll, matchTags, tagsFor } from "@/tags/filter";
import { activitiesOfTitle, sameOffer } from "@/tags/offer-tags";
import { doorsWithOfferTags, offersOf, relevantOffers, tagsForOffer } from "@/tags/offers";
import type { Tag } from "@/tags/tags";

const tag = <T>(value: T): Tag<T> => ({ value, evidence: "e", sourceUrl: "https://x.example/p", readAt: "2026-12-04T00:00:00Z" });

test("two names are the same tour only when their own words agree", () => {
  assert.equal(sameOffer("Husky Safari 10 km", "10 km husky safari"), 1);
  assert.ok(sameOffer("Northern Lights Photography Tour", "Reindeer Farm Visit") < 0.5);
  assert.deepEqual(activitiesOfTitle("Snowmobile Safari to a Reindeer Farm"), ["reindeer", "snowmobile"]);
});

test("duration and group size are read from plain words", () => {
  assert.equal(filtersFromQuery("reindeer sleigh ride shorter than 2 hours").maxDurationHours, 2);
  assert.equal(filtersFromQuery("ice fishing for a group of 10").groupSize, 10);
  assert.equal(filtersFromQuery("husky safari under 100 euros").maxDurationHours, undefined);
});

test("a price filter is answered by a tour of the activity asked for, never by the cheapest thing the business sells", () => {
  // Every business with husky tours whose cheapest husky tour costs more than 100 euros must not pass "husky under 100",
  // whatever its business level price says.
  let checked = 0;
  for (const id of doorsWithOfferTags()) {
    const husky = relevantOffers(id, "husky").filter((o) => o.tags.priceFromEur);
    // Only businesses where every husky tour has an adult price stated on its page give a sure yes or no.
    if (!husky.length || relevantOffers(id, "husky").some((o) => !o.tags.priceFromEur || o.tags.priceFromEur.lowest)) continue;
    const cheapest = Math.min(...husky.map((o) => o.tags.priceFromEur!.value));
    const m = matchAll(id, { activity: "husky", maxPriceEur: 100 });
    assert.equal(m.match, cheapest <= 100 ? "yes" : "no", `${id}: cheapest husky tour ${cheapest}`);
    if (m.match === "yes") assert.ok(m.offer && m.offer.tags.priceFromEur!.value <= 100 && m.offer.activities.includes("husky"));
    checked++;
  }
  assert.ok(checked >= 5, `only ${checked} businesses checked`);
});

test("a lowest price from a booking system is a floor: above the limit is no, below it the adult price is unknown", () => {
  const low = { ...tag(15), lowest: true as const };
  assert.equal(matchTags({ priceFromEur: low }, { maxPriceEur: 100 }).match, "not stated");
  assert.equal(matchTags({ priceFromEur: low }, { maxPriceEur: 10 }).match, "no");
  assert.equal(matchTags({ priceFromEur: tag(65) }, { maxPriceEur: 100 }).match, "yes");
});

test("a business whose tours we hold, none of them the activity asked for, is unknown and not a match", () => {
  const id = doorsWithOfferTags().find((d) => relevantOffers(d, "horse riding").length === 0 && (tagsFor(d)?.tags.priceFromEur?.value ?? 999) <= 50);
  assert.ok(id, "no such business in the file");
  assert.equal(matchAll(id!, { activity: "horse riding", maxPriceEur: 50 }).match === "yes", false);
});

test("with no tour tags the business level tags still answer", () => {
  const id = Object.keys({ a: 1 }) && "door-none";
  assert.equal(offersOf(id).length, 0);
  assert.equal(matchAll(id, { maxPriceEur: 50 }).match, "not stated");
});

test("recommend gets the tour's own fields first and the business's as fallback", () => {
  const id = doorsWithOfferTags()[0];
  const o = offersOf(id)[0];
  const got = tagsForOffer(id, o.title, { minimumAge: tag(99), languages: tag(["english"]) });
  assert.deepEqual(got.fromOffer.sort(), Object.keys(o.tags).sort());
  assert.deepEqual(got.tags.languages?.value, ["english"]);
  if (o.tags.minimumAge) assert.equal(got.tags.minimumAge?.value, o.tags.minimumAge.value);
  else assert.equal(got.tags.minimumAge?.value, 99);
  assert.equal(tagsForOffer(id, "a tour that does not exist anywhere", { minimumAge: tag(7) }).fromOffer.length, 0);
});

test("compare rows are checked by their own price and their tour's tags", () => {
  const rows = [
    { doorId: "door-none", offer: "Cheap ride", priceAdultEur: 65 },
    { doorId: "door-none", offer: "Long safari", priceAdultEur: 240 },
    { doorId: "door-none", offer: "No price" },
  ];
  const out = compareFilter({ maxPriceEur: 100 }).apply(rows);
  assert.deepEqual(out.rows.map((r) => r.offer), ["Cheap ride", "No price"]);
  assert.equal((out.rows[1] as { matchesFilters?: string }).matchesFilters, "not stated");
  assert.equal(compareFilter({}).apply(rows).rows.length, 3);
  assert.equal(matchTags({ minimumAge: tag(4) }, { childAge: 3 }).match, "no");
});
