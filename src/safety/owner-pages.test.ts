// Run: pnpm dlx tsx --test src/safety/owner-pages.test.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { Counter } from "@/safe/limits";
import { REMOVALS_PER_ADDRESS, REMOVALS_PER_DAY, removalRefusal, removerOf } from "./removal-limit";

function counter(): Counter {
  const keys = new Map<string, number>();
  return {
    async incr(key) {
      keys.set(key, (keys.get(key) ?? 0) + 1);
      return keys.get(key)!;
    },
  };
}
const now = new Date("2026-12-04T10:00:00Z");

test("one address removes 2 listings a day, the third is refused", async () => {
  const c = counter();
  const me = removerOf(new Headers({ "x-forwarded-for": "203.0.113.7" }));
  assert.ok(!me.includes("203.0.113"));
  for (let i = 0; i < REMOVALS_PER_ADDRESS; i++) assert.equal(await removalRefusal(me, c, now), null);
  assert.match((await removalRefusal(me, c, now)) ?? "", /one address/);
  const other = removerOf(new Headers({ "x-forwarded-for": "203.0.113.8" }));
  assert.equal(await removalRefusal(other, c, now), null);
});

test("everyone together removes 15 a day, however many addresses a script uses", async () => {
  const c = counter();
  for (let i = 0; i < REMOVALS_PER_DAY; i++) assert.equal(await removalRefusal(`address-${i}`, c, now), null);
  assert.match((await removalRefusal("address-new", c, now)) ?? "", /in total/);
  assert.equal(await removalRefusal("address-new", c, new Date("2026-12-05T10:00:00Z")), null, "the count starts again the next day");
});

test("counter down: no removal", async () => {
  const down: Counter = { incr: async () => Promise.reject(new Error("store down")) };
  assert.match((await removalRefusal("a", down, now)) ?? "", /cannot be reached/);
});

// Every server action of the owner pages asks for the stage key before it reads or writes anything.
const ACTION_FILES = [
  "src/app/(owner)/claim/[doorId]/payment-action.ts",
  "src/app/(owner)/earnings/actions.ts",
];

test("owner actions start with the stage key check", () => {
  for (const file of ACTION_FILES) {
    for (const body of readFileSync(file, "utf8").split("export async function ").slice(1)) {
      assert.match(body, /^[^{]*\{\s*await requireStageAction\(\);/, `${file}: ${body.slice(0, 30)}`);
    }
  }
  const claim = readFileSync("src/app/(owner)/claim/[doorId]/actions.ts", "utf8");
  for (const body of claim.split("export async function ").slice(1)) {
    const name = body.slice(0, body.indexOf("("));
    if (name === "claimDoor") assert.match(body, /if \(isDemoDoorId\(door\.id\)\) await requireStageAction\(\);/, "claimDoor: a demo business needs the key");
    else assert.match(body, /^[^{]*\{\s*await requireStageAction\(\);/, `claim action ${name} does not start with the key check`);
  }
  // The three answers of the confirm page all go through one function, which checks first.
  const answer = readFileSync("src/app/(owner)/r/[bookingId]/actions.ts", "utf8");
  assert.match(answer, /async function answer\([^)]*\) \{\s*await requireStageAction\(\);/);
  for (const body of answer.split("export async function ").slice(1)) assert.match(body, /await answer\(formData/);
});

test("owner pages ask for the key, and removing a listing is capped", () => {
  for (const file of ["src/app/(owner)/claim/[doorId]/page.tsx", "src/app/(owner)/earnings/[doorId]/page.tsx", "src/app/(owner)/r/[bookingId]/page.tsx"]) {
    assert.ok(readFileSync(file, "utf8").includes("await requireStagePage("), file);
  }
  const remove = readFileSync("src/doors/card/actions.ts", "utf8");
  assert.ok(remove.includes("removalRefusal(") && remove.includes("if (isDemoDoorId(door.id)) await requireStageAction();"));
});
