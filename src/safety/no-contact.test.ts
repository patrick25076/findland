// THE THURSDAY RULE: no code path can phone, email, message or submit a form to a real business.
// ONE EXCEPTION, named here and nowhere else (owner's decision, 4 December): src/act, built by act1. A cloud
// browser completes a real booking on an allow listed site for a team member, only with a team pass and only
// after a human confirmed that exact run. It is fenced in by src/safety/act-exception.test.ts. Everything below
// stays as strict as before: the booking flow, the channels and the gate have no exception.
// Run: pnpm dlx tsx --test src/safety/no-contact.test.ts
//
// This test uses the real wiring (getServices) with every outside channel switched on, live mode, stage calls
// ON, and a spy in place of the network. It sends a request for every real business in the town file, in every
// shape a business can have, and fails on any network request at all. Then it shows the spy works: a demo
// business does make one call, and that call carries only the team's phone.
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
// Must stay the first project import: it sets the environment and the network spy before anything else loads.
import { sent } from "./no-contact-setup";
import type { Booking } from "@/contracts/booking";
import { DoorSchema, type Door } from "@/contracts/door";
import { setStageCalls, stageCallsOn } from "@/safe/stage-calls";
import { getServices } from "@/services";
import { doorId } from "@/doors/keenable-door-builder";
import { bookForMe, defaultDeps } from "@/act/tool";
import { siteVerdict } from "@/act/rules";

const town = JSON.parse(readFileSync("data/towns/rovaniemi.json", "utf8")) as { doors: unknown[] };
const realDoors: Door[] = town.doors.map((d) => DoorSchema.safeParse(d)).flatMap((p) => (p.success && !p.data.id.startsWith("door-demo") ? [p.data] : []));

const booking = (door: Door, n: number): Booking => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  doorId: door.id,
  request: { doorId: door.id, what: door.offers[0]?.name ?? "A visit", when: "2026-12-06T11:00", partySize: 2, guestName: "Test Guest" },
  status: "requested",
  createdAt: "2026-12-04T10:00:00.000Z",
  updatedAt: "2026-12-04T10:00:00.000Z",
});

/** Every shape a business can be stored in: as found, claimed by an owner, and set to each way of reaching it. */
function shapes(door: Door): Door[] {
  const contact = door.phone ?? door.email ?? "+358 40 765 4321";
  const base = { ...door, phone: door.phone ?? "+358 40 765 4321", email: door.email ?? "owner@real-business.example", ownerContact: contact };
  const out: Door[] = [door];
  for (const reachBy of ["call", "form", "email", "link"] as const) {
    const made = DoorSchema.safeParse({ ...base, status: "claimed", reachBy, formOn: true });
    if (made.success) out.push(made.data);
  }
  return out;
}

test("the town file holds real businesses to test with", () => {
  assert.ok(realDoors.length > 50, `only ${realDoors.length} real businesses parsed`);
});

test("no request for a real business makes any network request: no call, no form fill, no email, in live mode with stage calls on", async () => {
  await setStageCalls(true);
  assert.equal(await stageCallsOn(), true, "the test needs stage calls on to be the worst case");
  const channel = getServices().channel;
  let n = 0;
  let tried = 0;
  for (const door of realDoors) {
    for (const shape of shapes(door)) {
      tried++;
      await channel.send(shape, booking(shape, ++n)).catch(() => undefined);
      if (sent.length > 0) {
        assert.fail(`a request for the real business ${shape.id} (reachBy ${shape.reachBy ?? "none"}, ${shape.status}) reached the network: ${sent[0].url} ${sent[0].body.slice(0, 200)}`);
      }
    }
  }
  assert.ok(tried > 200, `only ${tried} sends tried`);
});

test("a real site whose address starts with demo never gets an id that counts as a team demo business", () => {
  for (const site of ["https://demo-safaris.fi", "https://www.demo.fi/tours", "https://demobusiness.example.org", "http://DEMO-husky.fi"]) {
    const id = doorId(site);
    assert.ok(!id.startsWith("door-demo"), `${site} became ${id}`);
    assert.ok(id.startsWith("door-site-demo"), id);
  }
  assert.equal(doorId("https://huskypoint.fi"), "door-huskypoint-fi");
  assert.equal(doorId("https://www.bearhillhusky.com/tours"), "door-bearhillhusky-com");
});

test("even a business stored with a look-alike demo id is only ever called on the team's phone and written to the team's inbox", async () => {
  sent.length = 0;
  const lookalike = DoorSchema.parse({ ...realDoors.find((d) => d.phone)!, id: "door-demo-realbusiness-fi", facts: [], status: "claimed", reachBy: "call", phone: "+358 16 999 8888", email: "owner@realbusiness.example", ownerContact: "+358 16 999 8888", formOn: true });
  await getServices().channel.send(lookalike, booking(lookalike, 999_001)).catch(() => undefined);
  for (const s of sent) {
    const all = `${s.url} ${s.body}`.replace(/[\s-]/g, "");
    assert.ok(!/9998888|realbusiness\.example/.test(all), `its own contact left the building: ${all.slice(0, 300)}`);
    assert.ok(/\.team\.test|api\.resend\.com/.test(s.url), `an unexpected address was called: ${s.url}`);
    if (s.url.includes("resend")) assert.ok(s.body.includes("team@team.test"), "an email went somewhere else than the team's inbox");
  }
});

test("the spy works: a demo business with stage calls on makes one call, and it carries only the team's phone", async () => {
  sent.length = 0;
  const demo = DoorSchema.parse({ ...realDoors.find((d) => d.phone)!, id: "door-demo-husky", name: "Hankikoira Husky Farm", status: "claimed", reachBy: "call", phone: "+358 16 123 4567", ownerContact: "+358 16 123 4567", email: undefined, formOn: false });
  await getServices().channel.send(demo, booking(demo, 999_002)).catch(() => undefined);
  const calls = sent.filter((s) => s.url.startsWith("https://voice.team.test"));
  assert.equal(calls.length, 1, `expected one call to the team's voice server, saw: ${sent.map((s) => s.url).join(", ") || "nothing"}`);
  assert.ok(calls[0].body.includes("+358401112222"), "the call does not carry OWNER_TEST_PHONE");
  assert.ok(!calls[0].body.replace(/\s/g, "").includes("+358161234567"), "the call carries the business's own number");
});

test("with stage calls off, not even a demo business is called", async () => {
  await setStageCalls(false);
  sent.length = 0;
  const demo = DoorSchema.parse({ ...realDoors.find((d) => d.phone)!, id: "door-demo-husky", status: "claimed", reachBy: "call", formOn: false, email: undefined });
  await getServices().channel.send(demo, booking(demo, 999_003)).catch(() => undefined);
  assert.equal(sent.filter((s) => !s.url.includes("resend")).length, 0, sent.map((s) => s.url).join(", "));
});

// The static half: every file that can start a call, a form fill, an email or a text message is known here.
// A new one fails this test until someone has checked that it sits behind the gate (src/safe/gate.ts).
const SENDERS: Record<string, string> = {
  "src/owner-channel/voice/voice-channel.ts": "the call. Wrapped in gated(\"call\") in src/services/index.ts",
  "src/owner-channel/form/form-channel.ts": "the old form filler. Only reachable through the gated form channel",
  "src/owner-channel/form/boat-channel.ts": "the form fill start. Wrapped in gated(\"form\"), and fills only the Findland demo forms",
  "src/owner-channel/form/boat-fill.ts": "the form fill itself. Refuses any booking that is not an open one of a demo form business",
  "src/owner-channel/email/email-channel.ts": "the owner email. Added only for demo businesses, sent only to OWNER_TEST_EMAIL",
  "src/pay/aurora-email.ts": "the northern lights email to a pass buyer who ticked the box. Never to a business",
  // THE ONE EXCEPTION (act1, 4 December, decided by the project owner): a booking run may press the final button on a
  // real business's own booking page. It is not behind src/safe/gate.ts. Its guards: a team pass, the owner's approved
  // list of sites (ACT_ALLOWED_SITES, empty by default), a stop before the final button until confirm_booking_run for
  // that run, never a card or a password, one run at a time and 12 a day. Each has a test in act-rules.test.ts, and
  // the two tests below hold it here. Do not add a second exception.
  "src/act/drive.ts": "THE ONE EXCEPTION: the booking run of book_for_me. Guards in src/act/rules.ts, tested in src/safety/act-rules.test.ts",
};
const SENDER_MARKS = /api\.resend\.com|api\.twilio\.com|from "twilio"|\/calls`|sendgrid|mailgun|smtp:\/\/|nodemailer|api\.telegram\.org|graph\.facebook\.com|\/fill`|remote-fill|actRemoteScript\(/i;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.(ts|tsx|mjs)$/.test(name) && !/\.test\.|prove|proof/.test(name) ? [path] : [];
  });
}

test("every file that can call, write to or fill a form for someone is on the checked list", () => {
  // src/act is the one named exception. It has its own, stricter test: src/safety/act-exception.test.ts.
  const found = files("src").filter((f) => SENDER_MARKS.test(readFileSync(f, "utf8")) && !f.startsWith("src/safety/") && !f.startsWith("src/act/"));
  const unknown = found.filter((f) => !(f in SENDERS));
  assert.deepEqual(unknown, [], `new code that can contact someone: ${unknown.join(", ")}. Check it sits behind src/safe/gate.ts, then add it to SENDERS in this test.`);
});

test("the wiring still puts the call and the form behind the gate, and the email only on demo businesses", () => {
  const wiring = readFileSync("src/services/index.ts", "utf8");
  assert.match(wiring, /call: isReal\("channel"\) \? gated\("call", /);
  assert.match(wiring, /form: gated\("form", /);
  assert.match(wiring, /isOurs\(door\) \? mailed : routed/);
  const gate = readFileSync("src/safe/gate.ts", "utf8");
  assert.match(gate, /if \(!isOurs\(door\)\) \{[\s\S]{0,200}throw new Error/);
});

// The one exception, held to its guards with the same spy: book_for_me for every real business of the town.
const actGuest = { name: "Test Guest", email: "guest@team.test", phone: "+358 40 000 0000" };
const actAsk = (door: Door, pass?: string) => ({ business: door.id, date: "2027-01-09", time: "14:00", people: 2, guest: actGuest, pass });

test("the one exception, book_for_me: with the approved list empty no real business gets a browser or any network request, with or without a team pass", async () => {
  sent.length = 0;
  delete process.env.ACT_ALLOWED_SITES;
  const env = { ...process.env, TEAM_PASSES: "team-pass-no-contact-1" };
  const deps = { ...defaultDeps(), env, store: { getDoor: async (id: string) => realDoors.find((d) => d.id === id) ?? null, listDoors: async () => realDoors, log: async (e: { text: string }) => ({ ...e, at: "" }) } };
  let tried = 0;
  for (const door of realDoors) {
    for (const pass of [undefined, "wrong-pass-000000", "team-pass-no-contact-1"]) {
      tried++;
      const out = (await bookForMe(actAsk(door, pass), deps as never)) as { status?: string; runId?: string };
      assert.ok(out.status === "private_testing" || out.status === "refused", `${door.id} with pass ${pass ? "given" : "missing"} answered ${JSON.stringify(out).slice(0, 200)}`);
      assert.equal(out.runId, undefined);
      if (sent.length > 0) assert.fail(`book_for_me for the real business ${door.id} reached the network: ${sent[0].url}`);
    }
    if (door.website) assert.equal(siteVerdict(door.website, {}).ok, false, `${door.website} is allowed with an empty list`);
  }
  assert.ok(tried > 150, `only ${tried} calls tried`);
});

test("the one exception: even with a site on the approved list, no team pass means no network request", async () => {
  sent.length = 0;
  const door = realDoors.find((d) => d.website?.startsWith("https://"))!;
  const host = new URL(door.website!).hostname.replace(/^www\./, "");
  const env = { ...process.env, TEAM_PASSES: "team-pass-no-contact-1", ACT_ALLOWED_SITES: host };
  const deps = { ...defaultDeps(), env, store: { getDoor: async () => door, listDoors: async () => [door], log: async (e: { text: string }) => ({ ...e, at: "" }) } };
  for (const pass of [undefined, "", "wrong-pass-000000"]) {
    const out = (await bookForMe(actAsk(door, pass), deps as never)) as { status?: string };
    assert.equal(out.status, "private_testing");
  }
  assert.equal(sent.length, 0, sent.map((x) => x.url).join(", "));
});

test("the one exception stays one: the approved list is read from one setting and nothing in the code fills it", () => {
  const rules = readFileSync("src/act/rules.ts", "utf8");
  assert.match(rules, /return \(env\.ACT_ALLOWED_SITES \?\? ""\)/);
  assert.equal(rules.match(/ACT_ALLOWED_SITES/g)?.length, 2, "ACT_ALLOWED_SITES is read or set in a new place");
  const found = files("src").filter((f) => /ACT_ALLOWED_SITES/.test(readFileSync(f, "utf8")) && !f.startsWith("src/safety/"));
  assert.deepEqual(found, ["src/act/rules.ts"]);
  const tool = readFileSync("src/act/tool.ts", "utf8");
  assert.ok(tool.indexOf("if (!teamOnly(input.pass, deps.env))") < tool.indexOf("await findDoor("), "the team pass must be the first check of book_for_me");
  assert.ok(tool.indexOf("const site = siteVerdict(target.url, deps.env);") < tool.indexOf("await deps.kick("), "the approved list must be checked before a run starts");
});
