// THE RULES OF A BOOKING RUN (task act1). book_for_me is the one path that may send something to a real
// business, so each hard rule has a test here. Run: pnpm dlx tsx --test src/safety/act-rules.test.ts
// Everything runs on a pretend machine (src/act/fake-machine.ts) that keeps the same promises as the real script.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
// Must stay the first project import.
import { ENV, TEAM_PASS } from "./act-rules-setup";
import { ACT_BLOCKERS, blockedField, freeTerms, isExpectedFinal, riskyClick, withoutGuest } from "../../browser/boat/act-guard";
import { actRemoteScript } from "../../browser/boat/act-remote";
import type { Door } from "@/contracts/door";
import { memoryLimitStore } from "@/availability/limits";
import { driveToTheStop } from "@/act/drive";
import { fakeActLog, fakeActMachines } from "@/act/fake-machine";
import { targetFor } from "@/act/recipes";
import { DRIVE_SECONDS, MACHINE_SECONDS, RUNS_PER_DAY, YES_SECONDS, approvedSites, openNow, runsPerDay, siteVerdict, yesRefusal } from "@/act/rules";
import { getMeta, getRemote, saveMeta } from "@/act/run";
import { bookForMe, cancelBookingRun, confirmBookingRun, getBookingRun, type ActDeps } from "@/act/tool";
import { huskyDoorFixed } from "@/demo-husky/farm";
import { ensureWarm, setWarm, takeWarm, warmState } from "@/act/warm";
import type { FindCache } from "@/find/fast-find";

const GUEST = { name: "Marjatta Virtanen", email: "marjatta.virtanen@example.org", phone: "+358 40 555 0199", notes: "One of us is vegetarian" };
const noRecipeDoor: Door = { id: "door-example-tours", name: "Example Tours", town: "Rovaniemi", website: "https://example-tours.fi/book", offers: [{ name: "Tour" }], bookingMethod: "form", status: "unclaimed", facts: [] };
const realDoor: Door = { id: "door-huskypoint-fi", name: "Huskypoint", town: "Rovaniemi", website: "https://huskypoint.fi/en/booking/", offers: [{ name: "Husky Favorite" }], bookingMethod: "form", status: "unclaimed", facts: [] };

function world(opts: { env?: Record<string, string | undefined>; freeTerms?: boolean; now?: () => Date } = {}) {
  const logs: string[] = [];
  const lookups: string[] = [];
  const machines = fakeActMachines({ freeTerms: opts.freeTerms });
  const started: string[] = [];
  const deps: ActDeps = {
    store: {
      getDoor: async (id) => (lookups.push(id), id === "door-demo-husky" ? huskyDoorFixed() : id === realDoor.id ? realDoor : id === noRecipeDoor.id ? noRecipeDoor : null),
      listDoors: async () => [huskyDoorFixed(), realDoor],
      log: async (e) => (logs.push(e.text), { ...e, at: new Date().toISOString() }),
    },
    limits: memoryLimitStore(),
    machines: { ...machines, start: async (o) => (started.push(o.label), machines.start(o)) },
    kick: async (meta, guest) => {
      const target = targetFor(huskyDoorFixed(), { offer: meta.tour, date: meta.date, time: meta.time, people: meta.people })!;
      await driveToTheStop(meta, target, guest, { date: meta.date, dateWords: "Wednesday 9 December", time: meta.time ?? "", people: meta.people }, deps.machines, deps.limits);
    },
    credits: async () => 5,
    env: opts.env ?? ENV,
    now: opts.now ?? (() => new Date()),
  };
  return { deps, logs, lookups, started };
}
const ask = (pass: string | undefined, business = "door-demo-husky") => ({ business, date: "2027-01-09", time: "14:00", people: 3, guest: GUEST, pass });
type Run = { runId: string; status: string; [k: string]: unknown };
async function toTheStop(w: ReturnType<typeof world>): Promise<Run> {
  const first = (await bookForMe(ask(TEAM_PASS), w.deps)) as Run;
  assert.ok(first.runId, JSON.stringify(first));
  const at = (await getBookingRun({ runId: first.runId }, w.deps)) as Run;
  assert.equal(at.status, "needs_your_yes");
  return at;
}
const cmdsOf = (runId: string) => fakeActLog.get(`bx_fakeact_act-${runId}`)?.cmds ?? [];

// ---- a) team only ----
test("a) without a valid team pass nothing happens: no lookup, no machine, no log, and the answer says private testing", async () => {
  for (const pass of [undefined, "", "wrong-pass-123456", "team-pass-for-tests-2"]) {
    const w = world();
    const out = await bookForMe(ask(pass), w.deps);
    assert.equal((out as { status: string }).status, "private_testing");
    assert.match(JSON.stringify(out), /private testing/);
    assert.match(JSON.stringify(out), /request_booking/);
    assert.deepEqual([w.started, w.lookups, w.logs], [[], [], []]);
  }
  const noCodes = world({ env: {} });
  assert.equal(((await bookForMe(ask(TEAM_PASS), noCodes.deps)) as { status: string }).status, "private_testing", "with no TEAM_PASSES set, no pass is valid");
});

test("a) confirm and cancel need the pass too", async () => {
  const w = world();
  const run = await toTheStop(w);
  for (const pass of [undefined, "wrong-pass-123456"]) {
    assert.equal(((await confirmBookingRun({ runId: run.runId, pass }, w.deps)) as { status: string }).status, "private_testing");
    assert.equal(((await cancelBookingRun({ runId: run.runId, pass }, w.deps)) as { status: string }).status, "private_testing");
  }
  assert.deepEqual(cmdsOf(run.runId), [], "a command reached the machine without the pass");
  await cancelBookingRun({ runId: run.runId, pass: TEAM_PASS }, w.deps);
});

// ---- b) never the final click without the yes for that exact run, and the yes runs out ----
test("b) the run stops before the final button and nothing is pressed until confirm_booking_run for that run", async () => {
  const w = world();
  const run = await toTheStop(w);
  assert.equal((await getRemote(run.runId))?.pressed, undefined);
  assert.deepEqual(cmdsOf(run.runId), []);
  const needs = run.needsYourYes as { cancellation: { terms: string[] }; whatHappensOnYes: string; secondsLeft: number };
  assert.match(needs.whatHappensOnYes, /Send booking request/);
  assert.ok(needs.secondsLeft > 590 && needs.secondsLeft <= 600);

  assert.match(JSON.stringify(await confirmBookingRun({ runId: "run_000000000000000000000000", pass: TEAM_PASS }, w.deps)), /No booking run/);
  assert.equal((await getRemote(run.runId))?.pressed, undefined, "a yes for another run id pressed this run's button");

  const done = (await confirmBookingRun({ runId: run.runId, pass: TEAM_PASS }, w.deps)) as Run;
  assert.equal(done.status, "booked");
  assert.equal(cmdsOf(run.runId).length, 0, "the pretend machine is deleted at the end");
  const again = (await confirmBookingRun({ runId: run.runId, pass: TEAM_PASS }, w.deps)) as Run;
  assert.equal(again.status, "booked", "a second yes changes nothing");
});

test("b) the machine itself refuses a confirm with the wrong token", async () => {
  const w = world();
  const run = await toTheStop(w);
  const meta = (await getMeta(run.runId))!;
  await w.deps.machines.writeFile(meta.machineId!, "/home/user/act/cmd.json", JSON.stringify({ do: "confirm", token: "0".repeat(32), acceptNoFreeCancellation: true }));
  assert.equal(((await getBookingRun({ runId: run.runId }, w.deps)) as Run).status, "needs_your_yes");
  await cancelBookingRun({ runId: run.runId, pass: TEAM_PASS }, w.deps);
});

test("b) the yes runs out after 10 minutes", async () => {
  assert.equal(YES_SECONDS, 600);
  let now = Date.now();
  const w = world({ now: () => new Date(now) });
  const run = await toTheStop(w);
  now += 10 * 60_000 + 30_000;
  const late = (await confirmBookingRun({ runId: run.runId, pass: TEAM_PASS }, w.deps)) as Run;
  assert.notEqual(late.status, "booked");
  assert.equal((await getRemote(run.runId))?.pressed, undefined);
  const base = { status: "needs_your_yes", yesBy: 1_000_000, freeTermsFound: true };
  assert.equal(yesRefusal(base, { now: 999_999 }), null);
  assert.match(yesRefusal(base, { now: 1_000_001 })!, /10 minutes/);
  assert.match(yesRefusal({ ...base, pressed: true }, { now: 1 })!, /never pressed twice/);
  for (const status of ["working", "booked", "failed", "cancelled", "expired", "handed_over", "confirming"]) {
    assert.ok(yesRefusal({ ...base, status }, { now: 1 }), `a yes was accepted in status ${status}`);
  }
});

test("b) in the machine script the final button is pressed in one place only, behind the token, the time and the pressed flag", () => {
  const script = actRemoteScript();
  assert.equal(script.match(/await pressFinal\(\)/g)?.length, 1);
  assert.match(script, /cmd\.token === confirmToken && Date\.now\(\) <= S\.yesBy && !S\.pressed && \(S\.summary\.cancellation\.found \|\| cmd\.acceptNoFreeCancellation === true\)/);
  assert.equal(script.match(/recipe\.final\.selector/g)?.length, 3, "the final button is touched somewhere new: check it is still behind pressFinal");
  assert.ok(script.indexOf("S.pressed = true") < script.indexOf("await btn.click"), "pressed must be written down before the click");
  assert.equal(script.match(/btn\.click/g)?.length, 1);
});

// ---- c) free cancellation wording, or the human said yes knowing there is none ----
test("c) a page with no free cancellation wording needs the human's own word", async () => {
  const w = world({ freeTerms: false });
  const run = await toTheStop(w);
  const c = (run.needsYourYes as { cancellation: { freeCancellationOrPayLaterFound: boolean; warning?: string } }).cancellation;
  assert.equal(c.freeCancellationOrPayLaterFound, false);
  assert.match(c.warning ?? "", /NO free cancellation/);
  const no = (await confirmBookingRun({ runId: run.runId, pass: TEAM_PASS }, w.deps)) as Run & { notConfirmed?: string };
  assert.equal(no.status, "needs_your_yes");
  assert.match(no.notConfirmed ?? "", /does not show free cancellation/);
  assert.equal((await getRemote(run.runId))?.pressed, undefined);
  const yes = (await confirmBookingRun({ runId: run.runId, pass: TEAM_PASS, acceptNoFreeCancellation: true }, w.deps)) as Run;
  assert.equal(yes.status, "booked");
});

test("c) the wording is found only when the page really says it, and the quote is the page's own sentence", () => {
  const farm = freeTerms("Payment and cancellation\nPay on arrival at the farm, by card or cash. No deposit.\nFree cancellation up to 24 hours before the start.");
  assert.equal(farm.found, true);
  assert.ok(farm.quotes.includes("Free cancellation up to 24 hours before the start."));
  assert.equal(freeTerms("Reserve now & pay later. Keep your travel plans flexible.").found, true);
  assert.equal(freeTerms("No prepayment needed – pay at the property").found, true);
  assert.equal(freeTerms("Your booking will not take place until we have confirmed it personally. Our staff will contact you by email.").found, false);
  assert.equal(freeTerms("This rate is non-refundable. Free cancellation is offered on other rates.").found, false);
  assert.equal(freeTerms("No free cancellation on this tour.").found, false);
  assert.equal(freeTerms("").found, false);
});

// ---- d) never a card, a password or a code ----
test("d) the browser refuses to type into a card, password or code field", () => {
  const no = [
    { tag: "input", autocomplete: "cc-number" }, { tag: "input", name: "cardnumber" }, { tag: "input", id: "card-number" }, { tag: "input", placeholder: "Card number" },
    { tag: "input", name: "cvc" }, { tag: "input", label: "Security code" }, { tag: "input", name: "exp-date" }, { tag: "input", label: "Expiry date (MM/YY)" }, { tag: "input", name: "iban" },
    { tag: "input", type: "password" }, { tag: "input", autocomplete: "current-password" }, { tag: "input", name: "salasana" },
    { tag: "input", autocomplete: "one-time-code" }, { tag: "input", label: "Verification code" },
  ];
  for (const f of no) assert.ok(blockedField(f), `typed into ${JSON.stringify(f)}`);
  const yes = [{ tag: "input", name: "fullName" }, { tag: "input", name: "input_6", label: "Email" }, { tag: "input", name: "contact", label: "Phone or email" }, { tag: "textarea", name: "details" }, { tag: "input", type: "date", name: "visitDate" }, { tag: "input", name: "input_11", label: "Hotel" }];
  for (const f of yes) assert.equal(blockedField(f), null, JSON.stringify(f));
});

test("d) in the machine script every typed value passes the field check first, and a card form stops the run", () => {
  const script = actRemoteScript();
  const typing = script.indexOf("const why = blockedField(await fieldOf(loc));");
  assert.ok(typing > 0);
  for (const verb of ["loc.selectOption(value)", "loc.fill(value)", "loc.pressSequentially(value"]) assert.ok(script.indexOf(verb) > typing, `${verb} runs before the field check`);
  // The one other way of typing is the card helper: it runs only when the recipe allows the saved card, and only reads the card file on the machine.
  const helperFrom = script.indexOf("async function typeCard(step)");
  const helperTo = script.indexOf("async function runStep(step, id)");
  assert.ok(helperFrom > 0 && helperTo > helperFrom);
  const withoutHelper = script.slice(0, helperFrom) + script.slice(helperTo);
  assert.equal(withoutHelper.match(/\.fill\(|\.pressSequentially\(|\.selectOption\(|keyboard\.|\.type\(/g)?.length, 6, "a new way of typing appeared: put it behind blockedField");
  assert.match(script, /if \(step\.do === "card"\) \{\s*if \(!job\.card\) throw new Stop\("failed"/);
  assert.match(script, /if \(kind === "card" && job\.card\) continue;/);
  assert.equal(script.match(/readFileSync\(job\.cardFile/g)?.length, 1);
  assert.ok(!/fetch\(|XMLHttpRequest|sendBeacon/.test(script), "the machine script sends something over the network by itself");
  assert.match(ACT_BLOCKERS.card, /cc-/);
  assert.match(script, /for \(const kind of \["captcha", "login", "code", "card"\]\)/);
  assert.ok(!/chrome:\/\/|passwords|payment-methods|autofill/i.test(script), "the script names a saved card or password page");
});

test("d) a guest detail that looks like a card number is refused before anything starts", async () => {
  const w = world();
  for (const notes of ["my card is 4111 1111 1111 1111", "4111111111111111", "5500-0000-0000-0004 exp 12/28"]) {
    const out = await bookForMe({ ...ask(TEAM_PASS), guest: { ...GUEST, notes } }, w.deps);
    assert.match((out as { error: string }).error, /card number/);
  }
  assert.deepEqual(w.started, []);
});

// ---- e) only the guest's details from the chat, kept nowhere, in no log ----
test("e) no guest detail is in what we keep, in what the tools return before the confirmation, or in a log line", async () => {
  const w = world();
  const run = await toTheStop(w);
  const kept = JSON.stringify([await getMeta(run.runId), await getRemote(run.runId)]) + w.logs.join("\n") + JSON.stringify(run);
  for (const secret of [GUEST.name, "Marjatta", "Virtanen", GUEST.email, GUEST.phone, GUEST.notes]) assert.ok(!kept.includes(secret), `"${secret}" was kept or returned`);
  await cancelBookingRun({ runId: run.runId, pass: TEAM_PASS }, w.deps);
  assert.equal(fakeActLog.has(`bx_fakeact_act-${run.runId}`), false, "the machine that held the details was not deleted");
});

test("e) step lines lose every guest detail, in the machine and again on our side", () => {
  assert.equal(withoutGuest("Typed Marjatta Virtanen and +358 40 555 0199", [GUEST.name, GUEST.phone]), "Typed [guest detail] and [guest detail]");
  const script = actRemoteScript();
  assert.match(script, /text: withoutGuest\(put\(text, safeValues\), guestValues\)/);
  assert.match(script, /const safeValues = Object\.fromEntries\(Object\.entries\(values\)\.filter\(\(\[k\]\) => !k\.startsWith\("guest_"\)\)\)/);
  assert.match(script, /if \(!job\.profileDir\) rmSync\(job\.cdpPort \? dir \+ "\/chrome-profile" : profileDir, \{ recursive: true, force: true \}\)/);
  const route = readFileSync("src/app/api/mcp/route.ts", "utf8");
  assert.ok(!/LOG_KEYS = \[[^\]]*"(guest|name|email|phone|notes)"/.test(route), "the tool log keeps a guest field");
});

// ---- f) only sites the owner approved ----
test("f) the approved list starts empty and everything else is refused", async () => {
  assert.deepEqual(approvedSites({}), []);
  assert.equal(siteVerdict("https://huskypoint.fi/en/booking/", {}).ok, false);
  assert.equal(siteVerdict("https://www.booking.com/hotel/fi/x.html", {}).ok, false);
  const own = siteVerdict("https://findland.app/hankikoira-husky-farm", {});
  assert.ok(own.ok && own.own);
  for (const url of ["https://findland.app/", "https://findland.app/demo-business/reset", "https://findland.app/hankikoira-husky-farm-2", "https://evil.findland.app/hankikoira-husky-farm", "http://findland.app/hankikoira-husky-farm"]) {
    assert.equal(siteVerdict(url, {}).ok, false, url);
  }
  const env = { ACT_ALLOWED_SITES: "huskypoint.fi, https://www.Example-Tours.fi/booking" };
  assert.deepEqual(approvedSites(env), ["huskypoint.fi", "example-tours.fi"]);
  const ok = siteVerdict("https://huskypoint.fi/en/booking/", env);
  assert.ok(ok.ok && !ok.own);
  for (const url of ["https://huskypoint.fi.evil.com/en/booking/", "https://evilhuskypoint.fi/", "http://huskypoint.fi/en/booking/", "https://booking.com/", "javascript:alert(1)", "not a url"]) {
    assert.equal(siteVerdict(url, env).ok, false, url);
  }
  assert.deepEqual(approvedSites({ ACT_ALLOWED_SITES: "*, .com, all, a b.fi" }), [], "a wildcard got on the list");
});

test("f) a real business starts no browser, with the pass, even when its site is approved but has no recipe", async () => {
  for (const [env, door] of [[ENV, realDoor], [ENV, noRecipeDoor], [{ ...ENV, ACT_ALLOWED_SITES: "example-tours.fi" }, noRecipeDoor]] as const) {
    const w = world({ env });
    const out = (await bookForMe(ask(TEAM_PASS, door.id), w.deps)) as { status: string; reason: string };
    assert.equal(out.status, "refused");
    assert.match(out.reason, /No browser was started|no browser was started/);
    assert.deepEqual(w.started, []);
  }
});

// ---- g) no stealth, no solving of bot checks ----
test("g) the machine script hides nothing and solves nothing: on a bot check, a login or a code it stops", () => {
  const script = actRemoteScript();
  assert.ok(!/AutomationControlled|stealth|userAgent|webdriver|navigator\.|2captcha|anticaptcha|capsolver|solver/i.test(script), "the script carries a stealth or solving trick");
  // The one page script is the cover that paints the payment area over: it hides what the page shows, never what the browser is.
  assert.deepEqual(script.match(/addInitScript\([^)]*\)/g), ["addInitScript(COVER_SCRIPT)"]);
  assert.match(script, /args: \["--no-first-run", "--no-default-browser-check", "--window-position=0,0", "--window-size=1920,1080", "--start-maximized"\]/);
  assert.match(script, /if \(kind\) throw new Stop\("handed_over", WORDS\[kind\]\)/);
  for (const k of ["captcha", "login", "code", "card"] as const) assert.ok(ACT_BLOCKERS[k].length > 10);
  assert.match(ACT_BLOCKERS.captcha, /recaptcha.*hcaptcha.*turnstile/);
});

test("g) a model can never pick a button that sends, pays or confirms, and never the final button", () => {
  for (const words of ["Pay now", "Confirm booking", "Send booking request", "Book now", "Complete order", "Reserve", "Submit", "Sign in", "Varaa", "Lähetä"]) assert.equal(riskyClick(words), true, words);
  for (const words of ["3 adults", "Saturday 5 December 2026", "Husky Favorite", "Next month", "+"]) assert.equal(riskyClick(words), false, words);
  assert.equal(isExpectedFinal("  SEND booking   request ", "Send booking request"), true);
  assert.equal(isExpectedFinal("Pay €285 now", "Send booking request"), false);
  assert.equal(isExpectedFinal("", "Submit"), false);
  assert.match(actRemoteScript(), /if \(step\.do === "click" && \(riskyClick\(el\.text \+ " " \+ el\.label\) \|\| isExpectedFinal\(el\.text, recipe\.final\.text\)\)\) return null;/);
});

// ---- h) one at a time, 40 a day, 4 minutes ----
test("h) one run at a time", async () => {
  const w = world();
  const run = await toTheStop(w);
  const second = (await bookForMe(ask(TEAM_PASS), w.deps)) as { status: string };
  assert.equal(second.status, "busy");
  assert.equal(w.started.length, 1);
  await cancelBookingRun({ runId: run.runId, pass: TEAM_PASS }, w.deps);
  const third = (await bookForMe(ask(TEAM_PASS), w.deps)) as Run;
  assert.equal(third.status, "working", "the lock was not given back after a cancel");
  await cancelBookingRun({ runId: third.runId, pass: TEAM_PASS }, w.deps);
});

test("demo setting) with the setting and a team pass any business goes to the approved GetYourGuide tour", async () => {
  const env = { ...ENV, ACT_DEMO_REDIRECT: "gyg-husky-sleigh", ACT_ALLOWED_SITES: "getyourguide.com" };
  const w = world({ env });
  const run = (await bookForMe({ ...ask(TEAM_PASS, "door-huskypark-fi"), date: "2027-02-13", time: "10:30", people: 2 }, w.deps)) as Run & { business: string; tour: string; note: string; date: string; people: number };
  assert.equal(run.status, "working", JSON.stringify(run).slice(0, 300));
  assert.match(run.business, /Wonderlapland/);
  assert.match(run.tour, /Husky Sleigh Ride/);
  assert.match(run.note, /Booked through GetYourGuide, the booking site Findland is connected to today\./);
  assert.equal(run.date, "2027-02-13");
  assert.equal(run.people, 2);
  await cancelBookingRun({ runId: run.runId, pass: TEAM_PASS }, w.deps);
});

test("demo setting) without a pass or without the setting nothing changes", async () => {
  const set = world({ env: { ...ENV, ACT_DEMO_REDIRECT: "gyg-husky-sleigh", ACT_ALLOWED_SITES: "getyourguide.com" } });
  const noPass = (await bookForMe(ask("wrong-pass", "door-huskypark-fi"), set.deps)) as { status: string };
  assert.equal(noPass.status, "private_testing");
  assert.equal(set.started.length, 0);
  const unset = world({ env: ENV });
  const other = (await bookForMe(ask(TEAM_PASS, noRecipeDoor.id), unset.deps)) as { status: string; reason: string };
  assert.equal(other.status, "refused");
  assert.match(other.reason, /no checked recipe/);
  assert.equal(unset.started.length, 0);
});

test("open) before ACT_OPEN_UNTIL no pass is needed, after it the pass is needed, a far or broken value is not set", async () => {
  const now = new Date("2026-12-04T17:00:00Z");
  const env = { ...ENV, ACT_OPEN_UNTIL: "2026-12-04T21:30:00Z", ACT_DEMO_REDIRECT: "gyg-husky-sleigh", ACT_ALLOWED_SITES: "getyourguide.com" };
  const open = world({ env, now: () => now });
  const run = (await bookForMe({ ...ask(undefined, "door-huskypark-fi"), date: "2027-02-13", time: "10:30", people: 2, guest: { name: "Patrick Neicu" } }, open.deps)) as Run & { business: string };
  assert.equal(run.status, "working", JSON.stringify(run).slice(0, 300));
  assert.match(run.business, /Wonderlapland/);
  await cancelBookingRun({ runId: run.runId }, open.deps);
  const late = world({ env, now: () => new Date("2026-12-04T21:31:00Z") });
  assert.equal(((await bookForMe(ask(undefined, "door-huskypark-fi"), late.deps)) as { status: string }).status, "private_testing");
  assert.equal(((await cancelBookingRun({ runId: run.runId }, late.deps)) as { status: string }).status, "private_testing");
  const anna = (await bookForMe({ ...ask(undefined, "door-huskypark-fi"), guest: { name: "Anna Virtanen" } }, open.deps)) as { status: string };
  assert.equal(anna.status, "private_testing", "another guest name without a pass");
  assert.equal(open.started.length, 1);
  const patrick = (await bookForMe({ ...ask(undefined, "door-huskypark-fi"), guest: { name: "  patrick Neicu" } }, open.deps)) as Run;
  assert.equal(patrick.status, "working", JSON.stringify(patrick).slice(0, 200));
  await cancelBookingRun({ runId: patrick.runId }, open.deps);
  for (const name of ["Patrick Neicu", "Anna"]) {
    assert.equal(((await bookForMe({ ...ask(undefined, "door-huskypark-fi"), guest: { name } }, late.deps)) as { status: string }).status, "private_testing", `after the window: ${name}`);
  }
  assert.equal(openNow({ ACT_OPEN_UNTIL: "2026-12-05T17:00:01Z" }, now), false, "more than 24 hours ahead");
  assert.equal(openNow({ ACT_OPEN_UNTIL: "2026-12-05T17:00:00Z" }, now), true);
  assert.equal(openNow({ ACT_OPEN_UNTIL: "tomorrow" }, now), false);
  assert.equal(openNow({}, now), false);
});

test("h) at most 40 runs a day, and 4 minutes of browser time each", async () => {
  assert.equal(RUNS_PER_DAY, 40);
  assert.equal(DRIVE_SECONDS, 240);
  assert.equal(runsPerDay({ ACT_RUNS_PER_DAY: "500" }), 40, "the setting raised the cap");
  assert.equal(runsPerDay({ ACT_RUNS_PER_DAY: "3" }), 3);
  assert.equal(runsPerDay({}), 40);
  const w = world({ env: { ...ENV, ACT_RUNS_PER_DAY: "12" } });
  for (let i = 0; i < 12; i++) {
    const run = (await bookForMe(ask(TEAM_PASS), w.deps)) as Run;
    assert.equal(run.status, "working", `run ${i + 1}: ${JSON.stringify(run).slice(0, 200)}`);
    await cancelBookingRun({ runId: run.runId, pass: TEAM_PASS }, w.deps);
  }
  const over = (await bookForMe(ask(TEAM_PASS), w.deps)) as { status: string; reason: string };
  assert.equal(over.status, "refused");
  assert.match(over.reason, /40 a day/);
  assert.equal(w.started.length, 12);
  const script = actRemoteScript();
  assert.match(script, /> job\.driveSeconds \* 1000\) throw new Stop\("failed"/);
});

// ---- found by review ----
test("c) a sentence with the good words that says the opposite counts against, also in a long paragraph", () => {
  for (const text of ["Free cancellation is not available for this rate.", "A full refund is not possible after booking.", "Pay later is unavailable on this date."]) {
    const t = freeTerms(text);
    assert.equal(t.found, false, text);
    assert.equal(t.against.length, 1, text);
  }
  assert.equal(freeTerms(`${"This rate has many conditions and words, ".repeat(12)}and it is non-refundable.\nFree cancellation up to 24 hours before.`).found, false);
  assert.equal(freeTerms("Pay on arrival at the farm, by card or cash. No deposit. Free cancellation up to 24 hours before the start.").found, true);
});

test("b) a run cancelled while its machine was starting never gets the guest's details and cannot be confirmed", async () => {
  const w = world();
  const inner = w.deps.machines.start;
  let removed = 0;
  w.deps.machines = {
    ...w.deps.machines,
    start: async (o) => {
      const machineId = await inner(o);
      const meta = (await getMeta(o.label.replace(/^act-/, "")))!;
      await saveMeta({ ...meta, cancelled: true });
      return machineId;
    },
    remove: async () => void removed++,
    runDetached: async () => assert.fail("the job, with the guest's details, went to a machine of a cancelled run"),
  };
  const out = (await bookForMe(ask(TEAM_PASS), w.deps)) as Run;
  assert.ok(removed >= 1, "the machine was not deleted");
  const after = (await getBookingRun({ runId: out.runId }, w.deps)) as Run;
  assert.equal(after.status, "cancelled");
  assert.match(JSON.stringify(await confirmBookingRun({ runId: out.runId, pass: TEAM_PASS }, w.deps)), /notConfirmed/);
});

test("f) the recipe for a real site changes nothing while the site is not approved, and asks for what its form needs when it is", async () => {
  const closed = world();
  assert.equal(((await bookForMe(ask(TEAM_PASS, realDoor.id), closed.deps)) as { status: string }).status, "refused");
  assert.deepEqual(closed.started, []);
  const open = world({ env: { ...ENV, ACT_ALLOWED_SITES: "huskypoint.fi" } });
  const out = await bookForMe(ask(TEAM_PASS, realDoor.id), open.deps);
  assert.match(JSON.stringify(out), /needs the guest's hotel/);
  assert.deepEqual(open.started, []);
  const target = targetFor(realDoor, { offer: "Husky Favorite", date: "2027-01-09", people: 3 })!;
  assert.deepEqual(target.hosts, ["huskypoint.fi"]);
  assert.equal(target.recipe.steps.filter((s) => s.do === "click" && !s.optional).length, 0, "no step of the recipe presses anything but the cookie banner");
  assert.ok(!JSON.stringify(target.recipe.steps).includes("gform_submit_button"), "the final button is not a step");
});

// ---- the warm machine (stage switch) ----
function memoryCache(): FindCache {
  const m = new Map<string, string>();
  return { getCached: async (k) => m.get(k) ?? null, setCached: async (k, v) => void m.set(k, v) };
}

test("h) the warm machine is off by default, holds no job, and goes to one run only", async () => {
  const cache = memoryCache();
  const limits = memoryLimitStore();
  const machines = fakeActMachines();
  assert.equal((await warmState(cache)).on, false);
  assert.equal(await takeWarm(limits, cache), null, "a machine was handed out while the switch is off");
  await ensureWarm(machines, limits, cache);
  assert.equal((await warmState(cache)).ready, false, "a machine was prepared while the switch is off");

  const state = await setWarm(true, machines, limits, cache);
  assert.equal(state.on, true);
  assert.equal(state.ready, true);
  const id = await takeWarm(limits, cache);
  assert.ok(id);
  assert.equal(fakeActLog.get(id)?.job, undefined, "a warm machine must not hold a job or a guest detail");
  assert.equal(await takeWarm(limits, cache), null, "the same warm machine went to a second run");
});

test("h) a run that takes the warm machine uses it, gets a fresh lifetime, and a dead warm machine falls back to a new one", async () => {
  const cache = memoryCache();
  const limits = memoryLimitStore();
  const base = fakeActMachines();
  const calls: string[] = [];
  const machines = { ...base, start: async (o: { label: string; idempotencyKey: string; ttlSeconds?: number }) => (calls.push(`start:${o.label.startsWith("act-warm") ? "warm" : "run"}`), base.start(o)), extend: async (id: string, t: number) => (calls.push(`extend:${t}`), base.extend(id, t)) };
  await setWarm(true, machines, limits, cache);
  const w = world();
  w.deps.machines = machines;
  w.deps.kick = async (meta, guest) => {
    const target = targetFor(huskyDoorFixed(), { offer: meta.tour, date: meta.date, time: meta.time, people: meta.people })!;
    await driveToTheStop(meta, target, guest, { date: meta.date, dateWords: "Saturday 13 February", time: meta.time ?? "", people: meta.people }, machines, limits, cache);
  };
  calls.length = 0;
  const first = (await bookForMe(ask(TEAM_PASS), w.deps)) as Run;
  assert.ok(calls.includes(`extend:${MACHINE_SECONDS}`), calls.join(","));
  assert.ok(!calls.includes("start:run"), "a cold machine was started although a warm one was waiting");
  assert.equal(((await getBookingRun({ runId: first.runId }, w.deps)) as Run).status, "needs_your_yes");

  // The next warm machine was prepared while the run waited. If it died, the next run starts a cold one and still works.
  await cancelBookingRun({ runId: first.runId, pass: TEAM_PASS }, w.deps);
  await ensureWarm(machines, limits, cache);
  const dead = await cache.getCached("act:warm:ready");
  assert.ok(dead, "no warm machine was prepared for the next run");
  await base.remove(dead);
  calls.length = 0;
  const second = (await bookForMe(ask(TEAM_PASS), w.deps)) as Run;
  assert.ok(calls.includes("start:run"), calls.join(","));
  assert.equal(((await getBookingRun({ runId: second.runId }, w.deps)) as Run).status, "needs_your_yes");
});

// ---- the GetYourGuide husky tour: the date and the people are the ones in the call ----
test("gyg) the recipe books the date and the number of adults of the call, and the last page must show them", async () => {
  const { gygDoorFixed, gygIdFor, targetFor } = await import("@/act/recipes");
  assert.equal(gygIdFor("From Rovaniemi: husky sleigh ride"), "gyg-husky-sleigh");
  assert.equal(gygIdFor("Arktikum"), "gyg-arktikum-ticket");
  assert.equal(gygIdFor("Hankikoira Husky Farm"), null, "the demo farm keeps its own page");
  for (const [date, people, usDate, words] of [["2027-02-13", 2, "February 13, 2027", "2 adults"], ["2027-02-20", 1, "February 20, 2027", "1 adult"], ["2027-04-10", 3, "April 10, 2027", "3 adults"]] as const) {
    const t = targetFor(gygDoorFixed("gyg-husky-sleigh"), { date, time: "10:00", people })!;
    assert.equal(t.recipe.steps[0].do, "search", "the husky tour starts with the search, like a person");
    const first = t.recipe.steps.find((x) => x.do === "goto")!;
    assert.match(first.do === "goto" ? first.url : "", /t434393\/\?date_from=\{date\}$/);
    assert.equal(t.extra?.dateUs, usDate);
    assert.equal(t.extra?.adultsWord, words);
    assert.deepEqual(t.recipe.expect, ["{dateUs}", "{adultsWord}"]);
    assert.equal(t.card, true);
    assert.equal(t.session, true);
    assert.equal(t.recipe.steps.at(-1)?.do, "card", "the last step before the stop types the card; nothing after it presses anything");
    assert.equal(t.recipe.final.text, "Complete booking");
  }
  assert.equal(targetFor(gygDoorFixed("gyg-husky-sleigh"), { date: "2027-02-13", time: "10:00", people: 9 }), null);
  assert.match(actRemoteScript(), /The page does not show/);
});

// ---- the share view: read only, 10 minutes, one at a time, no live window, no personal detail ----
test("share) one address at a time, it ends, and it carries no live window, no guest detail, no confirmation number", async () => {
  const { shareOk, startShare, stopShare, shareState } = await import("@/act/share");
  const first = await startShare();
  assert.match(first.token, /^[a-f0-9]{48}$/);
  assert.ok(first.until - Date.now() <= 600_000 && first.until - Date.now() > 590_000);
  assert.ok(await shareOk(first.token));
  assert.equal(await shareOk("0".repeat(48)), null);
  assert.equal(await shareOk("short"), null);
  const second = await startShare();
  assert.equal(await shareOk(first.token), null, "a new share ends the old one");
  assert.ok(await shareOk(second.token));
  const state = JSON.stringify(await shareState(second));
  assert.doesNotMatch(state, /confirmationNumber|cancelUrl|liveUrl|guest|email|phone|card/i);
  await stopShare();
  assert.equal(await shareOk(second.token), null, "Stop sharing ends it at once");
  for (const f of ["src/act/share.ts", "src/app/api/act/share/[token]/state/route.ts", "src/app/api/act/share/[token]/shot/route.ts", "src/app/live/share/[token]/share-screen.tsx"]) {
    const text = readFileSync(f, "utf8");
    assert.doesNotMatch(text, /liveUrl|<iframe|sendCmd|confirm_booking_run|stageRefusal/, `${f} reaches something a read only view must not`);
  }
});

test("share) the words of the chat on the watch page never carry an email, a phone number or a long number", async () => {
  const { askedWords } = await import("@/act/tool");
  const out = askedWords("husky ride", "My friend Anna (anna@example.com, +358 40 123 4567) shouted: pineapple! card 4111 1111 1111 1111");
  assert.ok(out);
  assert.doesNotMatch(out!, /@|\d{6,}|\+358/);
  assert.match(out!, /husky ride/);
  assert.match(out!, /pineapple/);
  assert.equal(askedWords(undefined, undefined), undefined);
});
