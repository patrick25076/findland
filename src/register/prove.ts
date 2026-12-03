// Run: pnpm dlx tsx src/register/prove.ts
// Checks the rules without the network (fake register), then one real lookup.
import assert from "node:assert/strict";
import { findBusinessIds, validBusinessId } from "@/register/business-id";
import { registeredLine } from "@/register/line";
import { fakeRegister, prhRegister } from "@/register/register";
import { checkRegistered, namesAgree, registeredFact, withRegistered } from "@/register/registered-fact";

async function main() {
  assert.equal(validBusinessId("0892158-4"), true);
  assert.equal(validBusinessId("0892158-5"), false);
  assert.deepEqual(findBusinessIds("Y-tunnus: 0892158-4, puh. 040 1234567-8, VAT FI08921584, tel 0400-1234567"), ["0892158-4"]);

  assert.equal(namesAgree("Lapland Safaris Group Oy", "Lapland Safaris"), true);
  assert.equal(namesAgree("Paytrail Oyj", "Wild Nordic"), false);
  assert.equal(namesAgree("Arctic Safaris", "Arctic Circle Safaris Rovaniemi"), false);
  assert.equal(namesAgree("Lapland Oy", "Lapland Welcome"), false);
  assert.equal(namesAgree("LVI-Lämsä Oy", "LVI-LÄMSÄ"), true);

  const page = ["Lapland Safaris, Koskikatu 1. Business ID 0892158-4"];
  const hit = await checkRegistered({ name: "Lapland Safaris", website: "https://laplandsafaris.com" }, page, fakeRegister);
  assert.equal(hit.company?.since, 1992);
  const fact = registeredFact(hit.company!);
  assert.deepEqual(registeredLine([fact]), {
    text: "Registered company since 1992, status active",
    businessId: "0892158-4",
    url: "https://tietopalvelu.ytj.fi/yritys/0892158-4",
  });
  // The ID of someone else on the page (a payment provider, a landlord): no line.
  const other = await checkRegistered({ name: "Husky Hill", website: "https://huskyhill.example" }, page, fakeRegister);
  assert.equal(other.company, null);
  assert.equal(other.why, "names differ");
  const none = await checkRegistered({ name: "Lapland Safaris" }, ["no number here"], fakeRegister);
  assert.equal(none.why, "no business ID");
  const down = {
    byBusinessId: async () => {
      throw new Error("down");
    },
  };
  const door = { name: "Lapland Safaris", facts: [] };
  assert.equal((await withRegistered(door, page, down)).facts.length, 0);
  assert.equal((await withRegistered(door, page, fakeRegister)).facts.length, 1);
  console.log("rules ok (fake register)");

  const real = await prhRegister.byBusinessId("0892158-4");
  console.log("real register:", real?.name, real?.since, real?.active ? "active" : "not active");
}

main();
