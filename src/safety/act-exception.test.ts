// Run: pnpm exec tsx --test src/safety/act-exception.test.ts
//
// THE ONE EXCEPTION to the rule that nothing is ever submitted to a real business (owner's decision, 4 December):
// src/act, built by act1. A cloud browser completes a real booking on a real site for a team member. Tools:
// book_for_me, get_booking_run, confirm_booking_run, cancel_booking_run.
// It is allowed only this narrow: a team pass on every call, a site allow list set by the lead, a stop before
// the final click until a human confirms that exact run, no card typed, no captcha solved, one run at a time,
// 12 a day. No phone call, no email, no message, ever.
//
// Every other path stays under src/safety/no-contact.test.ts with no exception. This file keeps the exception
// from spreading: the rest of the code cannot reach src/act, and src/act cannot reach the call and email code.
// The findings of the code review are in tasks/NOTE-for-act1-security.md.
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

export const ACT_FOLDER = "src/act";
const ACT_TOOLS = ["book_for_me", "get_booking_run", "confirm_booking_run", "cancel_booking_run"];

function files(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.(ts|tsx|mjs)$/.test(name) ? [path] : [];
  });
}
const code = (f: string) => readFileSync(f, "utf8");
const notTest = (f: string) => !/\.test\./.test(f);
const IMPORTS_ACT = /from\s+["']@\/act(\/|["'])|import\(\s*["']@\/act(\/|["'])/;

test("only the connector route and pages under src/app can reach src/act: the booking flow, the channels and the gate cannot", () => {
  const reach = files("src").filter((f) => !f.startsWith(`${ACT_FOLDER}/`) && !f.startsWith("src/safety/") && IMPORTS_ACT.test(code(f)));
  const wrong = reach.filter((f) => !f.startsWith("src/app/"));
  assert.deepEqual(wrong, [], `code outside src/app reaches the real booking browser: ${wrong.join(", ")}`);
});

test("src/act cannot phone, email or message anyone, and does not use the owner channels", () => {
  const marks = /api\.resend\.com|api\.twilio\.com|from "twilio"|\/calls`|sendgrid|mailgun|smtp:\/\/|nodemailer|api\.telegram\.org|graph\.facebook\.com|@\/owner-channel|@\/services["']|real-voice|OWNER_TEST_PHONE/i;
  const wrong = files(ACT_FOLDER).filter(notTest).filter((f) => marks.test(code(f)));
  assert.deepEqual(wrong, [], `src/act may only drive the booking browser: ${wrong.join(", ")}`);
});

test("the four act tools exist nowhere else: no second way to start, confirm or cancel a real booking run", () => {
  const named = new RegExp(`registerTool\\(\\s*["'](${ACT_TOOLS.join("|")})["']`);
  const wrong = files("src").filter(notTest).filter((f) => named.test(code(f)) && f !== "src/app/api/mcp/route.ts");
  assert.deepEqual(wrong, [], wrong.join(", "));
});

// These hold from the moment src/act has code. Before that there is nothing to check.
const act = files(ACT_FOLDER).filter(notTest);
const all = act.map(code).join("\n");

test("src/act asks for a team pass, in constant time, with the one shared check", { skip: act.length === 0 && "src/act has no code yet" }, () => {
  assert.match(all, /isTeamPass\(/, "src/act must use isTeamPass from @/safety/team-pass, never its own comparison");
  assert.doesNotMatch(all, /TEAM_PASSES[^\n]*(split|includes|===|==)/, "src/act compares team codes itself");
});

test("src/act never prints a team code, a card number or the browser's sign in", { skip: act.length === 0 && "src/act has no code yet" }, () => {
  assert.doesNotMatch(all, /console\.(log|error|warn)\([^)]*\b(pass|password|cardNumber|cvv|cvc|token|cookie)\b[^)]*\)/i);
});

test("a run on a real site is for the team: the state route and the confirmation picture ask for the stage key", () => {
  const state = code("src/app/api/act/state/route.ts");
  assert.match(state, /real && !team && q\.get\("id"\) === "last"/, "id=last is open to strangers for real runs");
  assert.match(state, /real && !team && run\.confirmation/, "the confirmation number of a real run is open to strangers");
  assert.match(state, /\(team \|\| !real\)/, "the credits of a real run are open to strangers");
  assert.match(code("src/app/api/act/shot/route.ts"), /name === "confirmation" && stageRefusal\(req\) !== null/);
});
