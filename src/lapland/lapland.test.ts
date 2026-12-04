// Run: pnpm dlx tsx --test src/lapland/*.test.ts
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import type { Door } from "@/contracts/door";
import type { DoorBuilder } from "@/contracts/door-builder";
import { FakeStore } from "@/fakes/fake-store";
import { fastFind, type FindCache } from "@/find/fast-find";
import { getDoor, type ToolServices } from "@/app/api/mcp/tools";
import { injectLaplandFile } from "./files";
import { onlyRovaniemi } from "./only-rovaniemi";
import { BASELINE_CASES, runCase } from "./baseline-cases";
import baseline from "./rovaniemi-baseline.json";

process.env.DEMO_ALL_CALLS = "off";

const fixtureDoor = (id: string, name: string, offer: string, town = "Levi") => ({
  id,
  name,
  town,
  municipality: "Kittilä",
  website: "https://example.com",
  offers: [{ name: offer, price: "99 €" }],
  bookingMethod: "phone" as const,
  status: "unclaimed" as const,
  facts: [],
  kind: "husky safari",
  lat: 67.8,
  lng: 24.8,
  placed: "osm" as const,
});
const LEVI_IDS = ["door-fixture-levi-husky", "door-fixture-levi-huskies"];

function fixture() {
  injectLaplandFile("levi", {
    doors: [
      fixtureDoor(LEVI_IDS[0], "Fixture Levi Husky Park", "Husky safari"),
      fixtureDoor(LEVI_IDS[1], "Fixture Levi Huskies", "Husky ride"),
    ],
  });
}
afterEach(() => injectLaplandFile("levi", undefined));

function deps(store = new FakeStore(), builds: string[] = []) {
  const doorBuilder: DoorBuilder = {
    build: async () => {
      throw new Error("no");
    },
    find: async (search) => {
      builds.push(search);
      return [];
    },
  };
  const cache: FindCache = { getCached: async () => null, setCached: async () => {} };
  return { store, doorBuilder, cache };
}

const ids = async (query: string, town?: string, d = deps()) => (await fastFind({ query, town }, d)).map((f) => f.door.id);

test("Rovaniemi answers are identical to the baseline", async () => {
  for (const c of BASELINE_CASES) {
    const expected = baseline.find((b) => b.query === c.query && b.town === c.town);
    assert.ok(expected, c.query);
    assert.deepEqual(await runCase(c), expected.results, c.query);
  }
});

test("a Lapland town finds its file by name, by municipality and from the question", async () => {
  fixture();
  for (const [q, t] of [["husky safari", "Levi"], ["husky safari", "Kittila"], ["husky safari", "Kittilä, Finland"], ["husky safari in Levi", undefined]] as const) {
    const got = await ids(q, t);
    for (const id of LEVI_IDS) assert.ok(got.includes(id), `${q} / ${t}`);
  }
});

test("a Lapland town never builds live", async () => {
  fixture();
  const builds: string[] = [];
  await ids("zzzz unknown thing", "Levi", deps(new FakeStore(), builds));
  assert.equal(builds.length, 0);
});

test("Rovaniemi and no-town searches never return Lapland doors", async () => {
  fixture();
  const store = new FakeStore();
  const stored: Door = { ...fixtureDoor("door-fixture-yllas-husky", "Fixture Ylläs Husky", "Husky safari", "Ylläs") } as unknown as Door;
  await store.saveDoor(stored);
  const lapIds = [...LEVI_IDS, stored.id];
  for (const [q, t] of [["husky safari", "Rovaniemi"], ["husky safari", undefined], ["husky", undefined]] as const) {
    const got = await ids(q, t, deps(store));
    for (const id of lapIds) assert.ok(!got.includes(id), `${q} / ${t} leaked ${id}`);
  }
  const yl = await ids("husky safari", "Yllas", deps(store));
  assert.ok(yl.includes(stored.id), "a stored Ylläs door is found by key");
  assert.ok(!yl.includes(LEVI_IDS[0]));
});

test("get_door reads a Lapland file door and saves it to the store", async () => {
  fixture();
  const store = new FakeStore();
  const s = { store } as unknown as ToolServices;
  const out = (await getDoor({ doorId: LEVI_IDS[0] }, s)) as { doorId?: string; error?: string };
  assert.equal(out.error, undefined);
  assert.ok(await store.getDoor(LEVI_IDS[0]));
  const none = (await getDoor({ doorId: "door-nope" }, s)) as { error?: string };
  assert.ok(none.error);
});

test("the Rovaniemi-only guard", async () => {
  fixture();
  const note = "This covers Rovaniemi only for now.";
  const no = await onlyRovaniemi({ town: "Levi" });
  assert.equal(no?.covered, false);
  assert.equal(no?.note, note);
  assert.equal(no?.town, "Levi");
  assert.equal((await onlyRovaniemi({ place: "Kittila" }))?.town, "Levi");
  assert.equal((await onlyRovaniemi({ question: "is a husky safari in Levi worth it" }))?.town, "Levi");
  assert.equal((await onlyRovaniemi({ businessId: LEVI_IDS[0] }))?.town, "Levi");
  assert.equal((await onlyRovaniemi({ doorId: "x" }, async () => "Ylläs"))?.town, "Ylläs");
  assert.equal(await onlyRovaniemi({ town: "Rovaniemi" }), null);
  assert.equal(await onlyRovaniemi({ question: "from Rovaniemi to Levi by bus" }), null);
  assert.equal(await onlyRovaniemi({ need: "husky safari" }), null);
  assert.equal(await onlyRovaniemi({}), null);
  assert.equal(await onlyRovaniemi({ businessId: "door-huskypoint-fi" }), null);
});
