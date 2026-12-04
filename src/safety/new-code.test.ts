// Run: pnpm dlx tsx --test src/safety/new-code.test.ts
// Agents add routes and tools fast. This test knows every route and server action that can write today, and
// how each one is protected. A new one fails here until someone has decided how it is protected.
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const KNOWN: Record<string, string> = {
  "src/app/(owner)/claim/[doorId]/actions.ts": "stage key on every action; claiming a real business needs its code",
  "src/app/(owner)/claim/[doorId]/payment-action.ts": "stage key",
  "src/app/(owner)/earnings/actions.ts": "stage key",
  "src/app/(owner)/r/[bookingId]/actions.ts": "stage key",
  "src/app/api/act/session/route.ts": "act1: stage key; a visible Chrome the owner signs in to by hand, no password passes through us",
  "src/app/api/act/share/route.ts": "act1: stage key; starts or stops a 10 minute read only share of the masked picture and the steps, one at a time",
  "src/app/api/act/warm/route.ts": "act1: stage key; starts only an empty machine (driver installed, no job, no guest detail), 30 minutes",
  "src/app/api/act/run/route.ts": "act1: starts only a run book_for_me made a moment ago (team pass, approved list, limits), with that run's secret, once",
  "src/app/api/availability/browse/route.ts": "only a stored check in state checking, once; daily cap and browser slots",
  "src/app/api/availability/route.ts": "limits per caller, daily cap of live checks",
  "src/app/api/creem/webhook/route.ts": "signature in constant time, secret per mode",
  "src/app/api/demo/reset/route.ts": "stage key",
  "src/app/api/form/fill/route.ts": "only an open booking of the demo form business, once",
  "src/app/api/keenable/demo-door/route.ts": "stage key",
  "src/app/api/keenable/demo-price/route.ts": "stage key",
  "src/app/api/keenable/refresh/route.ts": "stage key",
  "src/app/api/keenable/watch/route.ts": "stage key",
  "src/app/api/mcp/route.ts": "limits per caller and per day, input lengths, the answer guard",
  "src/app/api/seo/revalidate/route.ts": "its own secret FINDLAND_REVALIDATE_SECRET as a bearer token, compared in constant time; 503 when the secret is not set; takes no input, only refreshes the guides cache",
  "src/app/api/town/build/route.ts": "stage key",
  "src/app/demo-business/contact/received/route.ts": "keeps nothing, shows back what was sent, escaped",
  "src/app/demo-business/edit/actions.ts": "stage key",
  "src/app/demo-business/reset/actions.ts": "stage key",
  "src/app/hankikoira-husky-farm/received/route.ts": "the public demo form; values escaped, 20 kept for a day, the list needs the stage key",
  "src/app/stage/route.ts": "the key page itself, 10 tries in 10 minutes",
  "src/doors/card/actions.ts": "removal capped per address and per day, demo businesses need the stage key",
};

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.(ts|tsx)$/.test(name) && !/\.test\./.test(name) ? [path] : [];
  });
}
const WRITES = /export (async function|const|function) (POST|PUT|PATCH|DELETE)\b|export \{[^}]*\b(POST|PUT|PATCH|DELETE)\b[^}]*\}|^"use server";/m;

test("every route and server action that can write is known, with how it is protected", () => {
  const found = files("src").filter((f) => WRITES.test(readFileSync(f, "utf8")));
  const unknown = found.filter((f) => !(f in KNOWN));
  assert.deepEqual(
    unknown,
    [],
    `new code that can write: ${unknown.join(", ")}. Decide how it is protected (stage key from @/safety/stage-key, a limit, or a signature), then add it to KNOWN in src/safety/new-code.test.ts.`,
  );
});

test("the ones protected by the stage key still carry the check", () => {
  for (const [file, how] of Object.entries(KNOWN)) {
    if (!how.startsWith("stage key")) continue;
    const text = readFileSync(file, "utf8");
    assert.ok(/requireStageAction\(\)|stageRefusal\(req(uest)?\)/.test(text), `${file} lost its stage key check`);
  }
});

test("the tool log keeps no guest name, question or traveller profile", () => {
  const route = readFileSync("src/app/api/mcp/route.ts", "utf8");
  assert.match(route, /logToolCall\(s, tool, forLog\(input\)/);
  assert.ok(!/logToolCall\(s, tool, (noPass\()?input/.test(route), "the whole input is logged again");
});
