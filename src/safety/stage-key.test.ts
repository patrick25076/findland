// Run: pnpm dlx tsx --test src/safety/stage-key.test.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { STAGE_COOKIE, safeNext, stageAllowed, stageAllowedRequest, stageCookieValue, stageKeyMatches, stageKeyState, stageRefusal } from "./stage-key";

const KEY = "a-long-stage-key-2026";
const prod = { NODE_ENV: "production", VERCEL: "1", STAGE_KEY: KEY };

test("production with no key, or a short key, is closed for everyone", () => {
  for (const env of [{ NODE_ENV: "production" }, { VERCEL: "1" }, { NODE_ENV: "production", STAGE_KEY: "short" }, { VERCEL: "1", STAGE_KEY: "   " }]) {
    assert.equal(stageKeyState(env), "closed");
    assert.equal(stageAllowed({ header: "short", cookie: stageCookieValue("short") }, env), false);
    assert.equal(stageAllowed({ header: "", cookie: "" }, env), false);
    assert.equal(stageKeyMatches("short", env), false);
  }
});

test("a developer's machine with no key is open, and with a key it is guarded", () => {
  assert.equal(stageKeyState({ NODE_ENV: "development" }), "open");
  assert.equal(stageAllowed({}, { NODE_ENV: "development" }), true);
  assert.equal(stageAllowed({}, { NODE_ENV: "development", STAGE_KEY: KEY }), false);
});

test("only the right key in the header or the right cookie opens a guarded route", () => {
  assert.equal(stageAllowed({}, prod), false);
  assert.equal(stageAllowed({ header: "wrong-key-wrong-key" }, prod), false);
  assert.equal(stageAllowed({ cookie: KEY }, prod), false, "the raw key is not a valid cookie");
  assert.equal(stageAllowed({ cookie: stageCookieValue("another-long-key") }, prod), false);
  assert.equal(stageAllowed({ header: KEY }, prod), true);
  assert.equal(stageAllowed({ cookie: stageCookieValue(KEY) }, prod), true);
  assert.equal(stageKeyMatches(` ${KEY} `, prod), true);
  assert.equal(stageKeyMatches(`${KEY}x`, prod), false);
});

test("a request is read from its cookie header or x-stage-key, and a stranger gets 401 with no detail", async () => {
  const req = (h: Record<string, string>) => new Request("https://findland.app/api/demo/reset", { method: "POST", headers: h });
  assert.equal(stageAllowedRequest(req({ cookie: `a=b; ${STAGE_COOKIE}=${stageCookieValue(KEY)}; c=d` }), prod), true);
  assert.equal(stageAllowedRequest(req({ "x-stage-key": KEY }), prod), true);
  assert.equal(stageRefusal(req({ "x-stage-key": KEY }), prod), null);
  const no = stageRefusal(req({ cookie: `${STAGE_COOKIE}=nope` }), prod);
  assert.equal(no?.status, 401);
  assert.ok(!(await no!.text()).includes(KEY));
});

test("after the key the browser only goes to a path on this site", () => {
  assert.equal(safeNext("/claim/door-demo-husky"), "/claim/door-demo-husky");
  assert.equal(safeNext("/live?focus=door-demo-husky"), "/live?focus=door-demo-husky");
  for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "", null, "/a b", "/x#<script>"]) {
    assert.equal(safeNext(bad), "/demo-business/reset");
  }
});

// The list of what must stay behind the key. A new team route goes here; removing a guard fails this test.
const GUARDED: [file: string, mark: string, times: number][] = [
  ["src/app/demo-business/reset/actions.ts", "await requireStageAction()", 3],
  ["src/app/demo-business/reset/page.tsx", "await requireStagePage(", 1],
  ["src/app/demo-business/edit/actions.ts", "await requireStageAction()", 1],
  ["src/app/demo-business/edit/page.tsx", "await requireStagePage(", 1],
  ["src/app/api/demo/reset/route.ts", "stageRefusal(req)", 1],
  ["src/app/api/keenable/demo-door/route.ts", "stageRefusal(req)", 1],
  ["src/app/api/keenable/demo-price/route.ts", "stageRefusal(req)", 1],
  ["src/app/api/keenable/refresh/route.ts", "stageRefusal(req)", 1],
  ["src/app/api/keenable/watch/route.ts", "stageRefusal(req)", 1],
  ["src/app/api/town/build/route.ts", "stageRefusal(req)", 1],
  ["src/app/api/creem/top-up/route.ts", "stageRefusal(request)", 1],
  ["src/app/api/act/warm/route.ts", "stageRefusal(req)", 2],
  ["src/app/api/act/session/route.ts", "stageRefusal(req)", 2],
  ["src/app/api/act/share/route.ts", "stageRefusal(req)", 2],
  ["src/app/live/session/page.tsx", "await requireStagePage(", 1],
  ["src/app/live/warm/page.tsx", "await requireStagePage(", 1],
];

test("every team page, action and route that changes something asks for the stage key", () => {
  for (const [file, mark, times] of GUARDED) {
    const found = readFileSync(file, "utf8").split(mark).length - 1;
    assert.ok(found >= times, `${file}: expected ${times} x "${mark}", found ${found}`);
  }
  // Every exported action of the reset page starts with the check.
  const actions = readFileSync("src/app/demo-business/reset/actions.ts", "utf8");
  for (const body of actions.split("export async function ").slice(1)) {
    assert.match(body, /^[^{]*\{\s*await requireStageAction\(\);/, `an action of the reset page does not start with the key check: ${body.slice(0, 40)}`);
  }
});
