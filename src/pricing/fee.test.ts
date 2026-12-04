// Run: pnpm dlx tsx --test src/pricing/fee.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { DoorSchema, type Door } from "@/contracts/door";
import { bookingValue, creditsFor, euroIn, feeFor, feeForBooking, feeForValue, feeLine, lowered, shownFee, withFee } from "@/pricing/fee";

const readAt = "2026-12-03T08:00:00.000Z";

function door(name: string, site: string, offers: [string, string?][], status: Door["status"] = "unclaimed"): Door {
  return DoorSchema.parse({
    id: `door-${name.toLowerCase().replace(/\W+/g, "-")}`,
    name,
    town: "Rovaniemi",
    website: site,
    offers: offers.map(([n, price]) => (price ? { name: n, price } : { name: n })),
    bookingMethod: "phone",
    status,
    facts: offers.map(([n, price]) => ({
      about: "offer",
      value: price ? `${n}, ${price}` : n,
      sourceUrl: `${site}/prices`,
      readAt,
    })),
  });
}

const sauna = door("Kemijoki Sauna", "https://kemijoki-sauna.example", [
  ["Public sauna slot", "12 €"],
  ["Private sauna hour", "alkaen 35,00 €"],
  ["Towel rental", "4 e"],
]);
const tour = door("Aurora Guides", "https://aurora-guides.example", [
  ["Northern lights tour", "€120 per adult"],
  ["Snowshoe walk", "89 EUR"],
  ["Ice fishing trip", "from 145 euro"],
]);
const expedition = door("Arctic Expeditions", "https://arctic-expeditions.example", [
  ["Five day ski expedition", "1 290 €"],
  ["Three day husky trip", "€890"],
  ["Overnight wilderness trip", "450 EUR per person"],
]);
const plumber = door("Putkiliike Lahtinen", "https://putki-lahtinen.example", [["Leak repair"], ["Pipe renovation"]]);

test("reads euro amounts the way pages write them", () => {
  assert.equal(euroIn("€145 per adult"), 145);
  assert.equal(euroIn("alkaen 89,00 €"), 89);
  assert.equal(euroIn("1 290 €"), 1290);
  assert.equal(euroIn("1.290,50 EUR"), 1290.5);
  assert.equal(euroIn("ask for an offer"), undefined);
  assert.equal(euroIn(undefined), undefined);
});

test("sauna, tour and expedition get 1, 3 and 6 credits", () => {
  assert.deepEqual([feeFor(sauna).credits, feeFor(sauna).level], [1, "small"]);
  assert.deepEqual([feeFor(tour).credits, feeFor(tour).level], [3, "standard"]);
  assert.deepEqual([feeFor(expedition).credits, feeFor(expedition).level], [6, "large"]);
});

test("the reason names the median price and the page it came from", () => {
  const fee = feeFor(tour);
  assert.equal(fee.medianEuro, 120);
  assert.equal(fee.sourceUrl, "https://aurora-guides.example/prices");
  assert.equal(fee.reason, "Your offers are mostly around 120 euro, source: aurora-guides.example/prices.");
});

test("a plumber with no prices gets the trades default: 3 credits", () => {
  const fee = feeFor(plumber);
  assert.deepEqual([fee.credits, fee.level, fee.sourceUrl], [3, "standard", undefined]);
  assert.match(fee.reason, /No prices on your pages.*trades/);
});

test("a door claimed before fee levels stays at 1 credit", () => {
  const old = { ...expedition, status: "claimed" as const };
  assert.equal(creditsFor(old), 1);
  assert.equal(shownFee(old).credits, 1);
});

test("the owner can ask for a lower level, never below small", () => {
  const claimed = withFee({ ...expedition, status: "claimed" }, feeFor(expedition));
  assert.equal(creditsFor(claimed), 6);
  const once = lowered(claimed)!;
  assert.deepEqual([once.creditsPerBooking, once.feeLevel], [3, "standard"]);
  const twice = lowered(once)!;
  assert.deepEqual([twice.creditsPerBooking, twice.feeLevel], [1, "small"]);
  assert.equal(lowered(twice), null);
});

test("the line the owner reads", () => {
  assert.equal(feeLine(), "Your fee: 3 euro per confirmed booking, 2% up to 8 euro over 150 euro.");
});

test("the fee per booking: €3, or 2% over €150, up to €8, in whole euros", () => {
  assert.equal(feeForValue(undefined), 3);
  assert.equal(feeForValue(89), 3);
  assert.equal(feeForValue(150), 3);
  assert.equal(feeForValue(178), 4);
  assert.equal(feeForValue(358), 7);
  assert.equal(feeForValue(520), 8);
});

test("a booking is worth the listed price, times the party when priced per person", () => {
  const door = {
    offers: [
      { name: "Northern lights evening tour by minibus, 3 hours, per person", price: "€89" },
      { name: "Husky safari, 2 hours", price: "€95 per person" },
      { name: "Private aurora tour, up to 4 people, 4 hours", price: "€520" },
      { name: "Sauna repair call-out" },
    ],
  } as unknown as Door;
  const ask = (what: string, partySize: number) => ({ what, partySize });
  assert.equal(bookingValue(door, ask("Northern lights evening tour by minibus, 3 hours, per person", 2)), 178);
  assert.equal(feeForBooking(door, ask("Northern lights evening tour by minibus, 3 hours, per person", 1)), 3);
  assert.equal(feeForBooking(door, ask("Husky safari, 2 hours", 2)), 4);
  assert.equal(feeForBooking(door, ask("Private aurora tour, up to 4 people, 4 hours", 4)), 8);
  assert.equal(feeForBooking(door, ask("Sauna repair call-out", 1)), 3);
  assert.equal(feeForBooking(door, ask("something else", 3)), 3);
});
