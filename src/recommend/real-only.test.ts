// Run: pnpm dlx tsx --test src/recommend/real-only.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { askedById, realOnly, realOnlyNow, wordsThatMatter } from "@/recommend/real-only";
import { stageOnCache } from "@/safe/stage-calls";

const rows = [{ doorId: "door-demo-husky" }, { doorId: "door-bearhill-husky" }, { doorId: undefined }, { doorId: "door-demo-aurora" }];
const id = (r: { doorId?: string }) => r.doorId;
const offCache = { getCached: async () => null, setCached: async () => {} };

test("every door-demo id is left out while stage calls are off", () => {
  assert.deepEqual(realOnly(rows, id, { stageOn: false }).map(id), ["door-bearhill-husky", undefined]);
});

test("demo businesses stay while stage calls are on", () => {
  assert.equal(realOnly(rows, id, { stageOn: true }).length, 4);
});

test("one asked for by its exact id stays, and only that one", () => {
  assert.deepEqual(realOnly(rows, id, { stageOn: false, asked: "door-demo-husky" }).map(id), ["door-demo-husky", "door-bearhill-husky", undefined]);
  assert.equal(askedById("husky farm door-demo", "door-demo-husky"), false);
  assert.equal(askedById("Hankikoira Husky Farm", "door-demo-husky"), false);
});

test("the stage switch is read from the store, and a store that fails counts as off", async () => {
  assert.equal((await realOnlyNow(rows, id, { cache: offCache })).length, 2);
  assert.equal((await realOnlyNow(rows, id, { cache: stageOnCache() })).length, 4);
  const broken = { getCached: async () => Promise.reject(new Error("down")), setCached: async () => {} };
  assert.equal((await realOnlyNow(rows, id, { cache: broken })).length, 2);
});

test("praise words in the question do not take part in the word match", () => {
  assert.equal(wordsThatMatter("best husky safari"), "husky safari");
  assert.equal(wordsThatMatter("What is the most popular northern lights tour"), "northern lights tour");
  assert.equal(wordsThatMatter("Best Western"), "Western");
  assert.equal(wordsThatMatter("the best"), "the best");
});
