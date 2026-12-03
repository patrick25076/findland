import assert from "node:assert/strict";
import { test } from "node:test";
import { auroraDoor } from "@/demo-aurora/door";
import { huskyDoorFixed } from "@/demo-husky/farm";
import { howToPayFromText, onePrice, payBlock } from "./pay-block";

const farm = huskyDoorFixed();

test("per person price from the site times people", () => {
  const pay = payBlock(farm, { what: "Husky safari, 2 hours", partySize: 2 });
  assert.equal(pay.whatToPay.total, 190);
  assert.equal(pay.whatToPay.pricePerPerson, 95);
  assert.equal(pay.whatToPay.sourceUrl, farm.website);
  assert.match(pay.whatToPay.text, /^€190 in total: 2 people x €95 per person/);
  assert.equal(pay.howToPay.kind, "on_arrival");
  assert.equal(pay.howToPay.text, "Pay on arrival at the business, card or cash.");
  assert.equal(pay.cancellation?.text, "Free cancellation up to 24 hours before the start.");
  assert.equal(pay.cancellation?.sourceUrl, farm.website);
});

test("the assistant's own wording of the offer still finds it", () => {
  assert.equal(payBlock(farm, { what: "2 hour husky safari", partySize: 3 }).whatToPay.total, 285);
  assert.equal(payBlock(farm, { what: "kennel visit", partySize: 4 }).whatToPay.total, 140);
});

test("a request that fits two prices gets no total", () => {
  const pay = payBlock(farm, { what: "husky safari", partySize: 2 });
  assert.equal(pay.whatToPay.total, undefined);
  assert.match(pay.whatToPay.text, /more than one price/);
});

test("no price on the site: no total, never invented", () => {
  const noPrice = { ...farm, offers: [{ name: "Leak repair" }], howToPay: undefined, facts: [] };
  const pay = payBlock(noPrice, { what: "Leak repair", partySize: 2 });
  assert.equal(pay.whatToPay.total, undefined);
  assert.match(pay.whatToPay.text, /not on the business's own site/);
  assert.equal(pay.howToPay.kind, "business_sends");
  assert.equal(pay.cancellation, undefined);
  assert.equal(payBlock(farm, { what: "reindeer ride", partySize: 2 }).whatToPay.total, undefined);
});

test("a price that is not per person is shown as written, not multiplied", () => {
  const aurora = auroraDoor();
  const priv = payBlock(aurora, { what: "Private aurora tour, up to 4 people, 4 hours", partySize: 4 });
  assert.equal(priv.whatToPay.total, undefined);
  assert.equal(priv.whatToPay.priceAsWritten, "€520");
  const evening = payBlock(aurora, { what: "Northern lights evening tour by minibus, 3 hours, per person", partySize: 2 });
  assert.equal(evening.whatToPay.total, 178);
  assert.equal(evening.howToPay.kind, "payment_link");
  assert.equal(evening.howToPay.url, "https://findland.app/kuura-aurora-tours/pay");
});

test("ranges and from-prices are not one price", () => {
  assert.equal(onePrice("from €89 per person"), undefined);
  assert.equal(onePrice("89-149 €"), undefined);
  assert.equal(onePrice("1 290 EUR"), 1290);
  assert.equal(onePrice("€95 per person"), 95);
});

test("the owner's one field", () => {
  assert.deepEqual(howToPayFromText("https://pay.example.fi/kuura"), { kind: "payment_link", url: "https://pay.example.fi/kuura" });
  assert.deepEqual(howToPayFromText("on arrival, card or cash"), { kind: "on_arrival", note: "card or cash" });
  assert.deepEqual(howToPayFromText("cash only"), { kind: "on_arrival", note: "cash only" });
  assert.equal(howToPayFromText("  "), undefined);
  assert.equal(howToPayFromText("http://pay.example.fi/x"), "bad_link");
});
