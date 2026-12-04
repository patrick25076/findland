import { randomBytes } from "node:crypto";
import { z } from "zod";
import type { Door } from "@/contracts/door";
import type { Store } from "@/contracts/store";
import { sharedLimitStore, type LimitStore } from "@/availability/limits";
import { teamCredits } from "@/act/credit";
import { LOCK_KEY, actMachines, finish, sendCmd, tick, watch, type Guest } from "@/act/drive";
import { GYG_DOOR_ID, GYG_HUSKY_ID, gygDoorFixed, gygIdFor, targetFor } from "@/act/recipes";
import { MACHINE_SECONDS, appUrl, bookAllowed, demoRedirect, helsinkiDay, runsPerDay, siteVerdict, teamOnly, yesRefusal } from "@/act/rules";
import { RUN_ID, TERMINAL, isOver, getMeta, getRemote, saveMeta, statusOf, type RunMeta } from "@/act/run";
import type { ActRemoteState } from "../../browser/boat/act-remote";
import type { BoatMachines } from "../../browser/boat/machines";
import { HUSKY_DOOR_ID, huskyDoorFixed } from "@/demo-husky/farm";
import { isPast } from "@/safe/input";
import { sharedStore } from "@/store/shared";

// The four tools of "Findland books for you". Team only for now. Rules: src/act/rules.ts.

const PASS = z.string().max(200).optional().describe("The Findland team's code. Booking for you is in private testing: without it nothing is opened or sent.");

export const BookForMeInput = z.object({
  business: z.string().min(2).max(120).describe("The doorId from find_businesses, or the business name"),
  offer: z.string().max(200).optional().describe("The tour or service in the business's own words"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe("YYYY-MM-DD"),
  time: z.string().regex(/^\d{2}:\d{2}$/).describe("Start time, HH:MM in Finnish time"),
  people: z.number().int().min(1).max(12),
  guest: z
    .object({
      name: z.string().min(2).max(80),
      email: z.string().max(120).optional(),
      phone: z.string().max(40).optional(),
      hotel: z.string().max(120).optional().describe("Where the guest stays, when the form asks for it"),
      notes: z.string().max(300).optional(),
    })
    .describe("Only what the user gave in this chat. Never guess a detail. Never a card number or a password."),
  pass: PASS,
});
export const RunIdInput = z.object({ runId: z.string().max(40).describe("The runId from book_for_me") });
export const ConfirmRunInput = z.object({
  runId: z.string().max(40),
  acceptNoFreeCancellation: z
    .boolean()
    .optional()
    .describe("True only when the page shows no free cancellation or pay later wording, you told the user that plainly, and they still said yes."),
  pass: PASS,
});
export const CancelRunInput = z.object({ runId: z.string().max(40), pass: PASS });

export type ActDeps = {
  store: Pick<Store, "getDoor" | "listDoors" | "log">;
  limits: LimitStore;
  machines: BoatMachines;
  /** Starts the first half of the run in the background. */
  kick: (meta: RunMeta, guest: Guest) => Promise<void>;
  credits: () => Promise<number | null>;
  env: Record<string, string | undefined>;
  now: () => Date;
};

async function kickOverHttp(meta: RunMeta, guest: Guest): Promise<void> {
  const t = Date.now();
  let outcome = "error";
  try {
    // Our own route, which does the work after it answers. The guest's details travel in the body and are not kept.
    const res = await fetch(`${appUrl()}/api/act/run`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: meta.id, kick: meta.kick, guest }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    outcome = "ok";
  } finally {
    console.log(`[act] kick ${meta.id} ${Date.now() - t}ms ${outcome}`);
  }
}

export const defaultDeps = (): ActDeps => ({
  store: sharedStore,
  limits: sharedLimitStore(),
  machines: actMachines(),
  kick: kickOverHttp,
  credits: teamCredits,
  env: process.env,
  now: () => new Date(),
});

const PRIVATE =
  "Booking for you is in private testing with the Findland team. Nothing was opened and nothing was sent. " +
  "Call request_booking for this business: it gives the booking plan with its own booking page, phone, email and prices, and the user books there directly.";

const CARD = /(?:\d[ -]?){13,19}/;

/** The demo farm is ours and fixed in code, so it is found even when the store was just emptied. */
export async function doorById(store: Pick<Store, "getDoor">, id: string): Promise<Door | null> {
  return (await store.getDoor(id)) ?? (id === HUSKY_DOOR_ID ? huskyDoorFixed() : (id === GYG_DOOR_ID || id === GYG_HUSKY_ID) ? gygDoorFixed(id) : null);
}

async function findDoor(store: ActDeps["store"], business: string): Promise<Door | null> {
  const byId = await doorById(store, business.trim());
  if (byId) return byId;
  const want = business.trim().toLowerCase();
  const gyg = gygIdFor(want);
  if (gyg) return gygDoorFixed(gyg);
  const all = await store.listDoors();
  return all.find((d) => d.name.toLowerCase() === want) ?? all.find((d) => d.name.toLowerCase().includes(want)) ?? null;
}

const dateWords = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

const WORDS: Record<string, string> = {
  working: "A browser is filling the booking page now. Give the user the watch address. Call get_booking_run every 5 seconds until the status changes.",
  needs_your_yes:
    "The browser stopped on the last page. NOTHING IS SENT YET. Show the user everything in needsYourYes, with the cancellation words quoted and the screenshot, and ask if they want to book. " +
    "Only when the user says yes in this chat, call confirm_booking_run with this runId. Never call it on your own.",
  confirming: "The final button was pressed and the browser is reading the confirmation page. Call get_booking_run in 5 seconds.",
  booked: "Sent. Show the confirmation text, the number when there is one, the screenshot, and how to cancel.",
  handed_over: "The browser stopped and did not go on. The user can finish by hand in the live window at the watch address. Read reason to the user.",
  failed: "The run stopped. Read reason to the user. Nothing was sent unless reason says otherwise.",
  cancelled: "The run was stopped. Nothing was sent.",
  expired: "No yes came within 10 minutes, so the browser was closed. Nothing was sent. Start again with book_for_me if the user still wants it.",
};

/** What a caller sees of a run. No secret of the run and no guest detail is in here. */
export function viewOf(meta: RunMeta, remote: ActRemoteState | null, now = Date.now()) {
  const base = appUrl();
  const status = statusOf(meta, remote, now);
  const shot = (name: string) => `${base}/api/act/shot?id=${meta.id}&name=${name}`;
  const s = remote?.summary;
  const sum = meta.pricePerPerson ? `${meta.people} x €${meta.pricePerPerson} = €${meta.people * meta.pricePerPerson}` : null;
  return {
    runId: meta.id,
    status,
    nextStep: WORDS[status],
    watchUrl: `${base}/live/run?id=${meta.id}`,
    screenshotUrl: shot("latest"),
    business: meta.operator,
    demoBusiness: meta.own ? true : undefined,
    tour: meta.tour,
    date: meta.date,
    time: meta.time,
    people: meta.people,
    site: meta.site,
    startedAt: meta.createdAt,
    words: meta.words,
    note: meta.note,
    machineNow: remote?.updatedAt,
    shotAt: remote?.shotAt,
    reason: meta.failedToStart ?? (status === "working" || status === "needs_your_yes" || status === "booked" ? undefined : remote?.reason),
    steps: (remote?.steps ?? []).map((x) => ({ atSecond: x.t, text: x.text, screenshotUrl: x.shot ? shot(x.shot) : undefined })),
    needsYourYes:
      status === "needs_your_yes" && s && remote?.yesBy
        ? {
            whatHappensOnYes: `The browser presses "${s.finalButton}" on ${meta.site}. ${meta.viaSession ? `That books it for real with the card saved on the machine. The page says what is charged today.` : `That sends this request to ${meta.operator}.`}`,
            business: s.operator || meta.operator,
            tour: s.tour || meta.tour,
            date: meta.date,
            time: meta.time,
            people: meta.people,
            totalOnPage: s.total || null,
            ourSum: s.total ? undefined : sum ? `${sum} (our sum from the price per person. The page shows no total)` : undefined,
            pricesOnPage: { text: s.prices || "The page shows no price here." },
            payNow: { text: s.payNow || "The page does not say what is paid now." },
            cancellation: {
              freeCancellationOrPayLaterFound: s.cancellation.found,
              terms: s.cancellation.quotes,
              against: { terms: s.cancellation.against },
              warning: s.cancellation.found
                ? undefined
                : "The page shows NO free cancellation, pay later or pay at the property wording. Tell the user that plainly before you ask. A yes then needs acceptNoFreeCancellation true.",
            },
            screenshotUrl: shot("review"),
            pageUrl: s.pageUrl,
            expiresAt: new Date(remote.yesBy).toISOString(),
            secondsLeft: Math.max(0, Math.round((remote.yesBy - now) / 1000)),
          }
        : undefined,
    confirmation:
      status === "booked" && remote?.confirmation
        ? {
            confirmationNumber: remote.confirmation.number,
            noNumber: remote.confirmation.number ? undefined : "The confirmation page shows no booking number.",
            text: remote.confirmation.text,
            screenshotUrl: shot("confirmation"),
            pageUrl: remote.confirmation.pageUrl,
            howToCancel: {
              cancelUrl: remote.confirmation.cancelUrl,
              terms: (remote.confirmation.howToCancel.length ? remote.confirmation.howToCancel : (s?.cancellation.quotes ?? [])).filter((q) => /cancel|refund|peruu/i.test(q)),
              how: remote.confirmation.cancelUrl
                ? "Open the business's own cancel link."
                : "The confirmation gives no cancel link. To cancel, the user contacts the business directly and names the date and the guest name.",
            },
          }
        : undefined,
    credit: meta.credit,
  };
}

const refused = (reason: string, extra: object = {}) => ({ status: "refused" as const, reason, nextStep: "Tell the user why. For the booking plan of this business call request_booking.", ...extra });

async function takeDaily(limits: LimitStore, cap: number, now: Date): Promise<boolean> {
  const day = helsinkiDay(now);
  for (let n = 0; n < cap; n++) {
    if (await limits.claim(`act:day:${day}:${n}`, 2 * 86400).catch(() => false)) return true;
  }
  return false;
}

/** Rule h, one run at a time. A run that ended without giving the lock back is cleaned up here. */
async function takeLock(deps: ActDeps): Promise<boolean> {
  if (await deps.limits.claim(LOCK_KEY, MACHINE_SECONDS).catch(() => false)) return true;
  const currentId = await deps.limits.getCached("act:current").catch(() => null);
  const current = currentId ? await getMeta(String(currentId)) : null;
  if (!current) return false;
  const status = statusOf(current, await getRemote(current.id), deps.now().getTime());
  if (!isOver(current, await getRemote(current.id), deps.now().getTime())) return false;
  await finish(current, deps.machines, deps.limits);
  if (await deps.limits.claim(LOCK_KEY, MACHINE_SECONDS).catch(() => false)) return true;
  // The shared store frees a key a second after it is given back.
  await new Promise((r) => setTimeout(r, 1200));
  return deps.limits.claim(LOCK_KEY, MACHINE_SECONDS).catch(() => false);
}

/** The words of the chat that go on the watch page. Never an email, a phone number, or a long number. */
export function askedWords(offer?: string, notes?: string): string | undefined {
  const clean = (t?: string) =>
    (t ?? "")
      .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "")
      .replace(/\+?\d[\d ()-]{5,}\d/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 160);
  const parts = [clean(offer), clean(notes)].filter(Boolean);
  return parts.length ? parts.join(" · ") : undefined;
}

export async function bookForMe(input: z.infer<typeof BookForMeInput>, deps: ActDeps = defaultDeps()) {
  // Rule a. Checked before anything else: without the team's pass not even the business is looked up.
  if (!bookAllowed(input.pass, input.guest?.name, deps.env, deps.now())) return { status: "private_testing" as const, message: PRIVATE, nextStep: "Call request_booking with the same business, date and people." };

  // The demo setting: for a valid team pass (or while ACT_OPEN_UNTIL is open) every call goes to the approved tour. The pass was checked above.
  const redirect = demoRedirect(deps.env);
  const door = (redirect ? await findDoor(deps.store, redirect) : null) ?? (await findDoor(deps.store, input.business));
  const redirected = Boolean(redirect && door && door.id === redirect);
  if (!door) return { error: `No business matches "${input.business}". Use the doorId from find_businesses.` };
  if (isPast(`${input.date}T${input.time}`, deps.now())) return { error: `${input.date} ${input.time} is in the past in Finland. Ask the user for a time that is still to come.` };
  const g = input.guest;
  if ([g.name, g.email, g.phone, g.hotel, g.notes].some((v) => v && CARD.test(v))) {
    return { error: "A guest detail looks like a card number. Findland never takes, types or reads a card number. Remove it and call again." };
  }

  const target = targetFor(door, { offer: input.offer, date: input.date, time: input.time, people: input.people });
  if (!target) return refused(`We have no checked recipe for the booking page of ${door.name} yet, so no browser was started.`, { business: door.name, bookingPage: door.website });
  // Rule f.
  const site = siteVerdict(target.url, deps.env);
  if (!site.ok) return refused(`${site.why} No browser was started.`, { business: door.name, bookingPage: door.website });

  const missing = (target.needs ?? []).filter((k) => !g[k]?.trim());
  if (missing.length) return { error: `The booking form of ${door.name} needs the guest's ${missing.join(", ")}. Ask the user, never guess, then call again.` };
  // Rule h.
  if (!(await takeLock(deps))) return { status: "busy" as const, reason: "Another booking run is in progress. Only one runs at a time. Try again in a few minutes.", retryAfterSeconds: 120 };
  if (!(await takeDaily(deps.limits, runsPerDay(deps.env), deps.now()))) {
    await deps.limits.release(LOCK_KEY).catch(() => {});
    return refused("Today's booking runs are used up (40 a day while this is in testing). No browser was started.");
  }

  const meta: RunMeta = {
    id: `run_${randomBytes(16).toString("hex")}`,
    createdAt: deps.now().toISOString(),
    key: target.key,
    own: site.own,
    doorId: door.id,
    operator: target.operator,
    tour: target.tour,
    site: site.host,
    date: input.date,
    time: input.time,
    people: input.people,
    pricePerPerson: target.pricePerPerson,
    kick: randomBytes(16).toString("hex"),
    confirmToken: randomBytes(16).toString("hex"),
    viaSession: Boolean(target.session),
    words: askedWords(redirected ? undefined : input.offer, target.session ? g.notes : undefined),
    note: redirected
      ? `${target.operator}: ${target.tour}. Booked through GetYourGuide, the booking site Findland is connected to today. The date and the number of people are the ones asked for. The start time is the one the tour page offers (shown on the payment page).`
      : undefined,
    started: false,
    cancelled: false,
    ended: false,
  };
  await saveMeta(meta);
  await deps.limits.setCached("act:current", meta.id, MACHINE_SECONDS + 600).catch(() => {});
  // Rule e: the log line names the business and the date, never the guest.
  await deps.store.log({ kind: "owner", doorId: door.id, text: `Booking run started: a cloud browser is opening ${target.operator}'s booking page for ${dateWords(input.date)}, ${input.people} people. It stops before anything is sent` }).catch(() => {});
  try {
    await deps.kick(meta, { name: g.name, email: g.email, phone: g.phone, notes: g.notes });
  } catch {
    const failed = { ...meta, failedToStart: "The cloud browser could not be started. Nothing was sent. Try again in a minute." };
    await saveMeta(failed);
    await finish(failed, deps.machines, deps.limits);
    return viewOf(failed, null, deps.now().getTime());
  }
  return viewOf(meta, null, deps.now().getTime());
}

async function fresh(runId: string, deps: ActDeps): Promise<{ meta: RunMeta; remote: ActRemoteState | null } | null> {
  if (!RUN_ID.test(runId)) return null;
  let meta = await getMeta(runId);
  if (!meta) return null;
  let remote = await getRemote(runId);
  // Read the machine again when nobody is watching it, at most every 2 seconds.
  if (!meta.ended && meta.machineId && (await deps.limits.claim(`act:tick:${runId}`, 2).catch(() => false))) {
    remote = await tick(meta, deps.machines).catch(() => remote);
  }
  if (!meta.ended && isOver(meta, remote, deps.now().getTime())) {
    await finish(meta, deps.machines, deps.limits);
    meta = (await getMeta(runId)) ?? meta;
  }
  return { meta, remote };
}

const NO_RUN = { error: "No booking run with this runId. Runs are kept for 3 days." };

export async function getBookingRun(input: z.infer<typeof RunIdInput>, deps: ActDeps = defaultDeps()) {
  const run = await fresh(input.runId, deps);
  return run ? viewOf(run.meta, run.remote, deps.now().getTime()) : NO_RUN;
}

export async function confirmBookingRun(input: z.infer<typeof ConfirmRunInput>, deps: ActDeps = defaultDeps()) {
  if (!teamOnly(input.pass, deps.env, deps.now())) return { status: "private_testing" as const, message: PRIVATE };
  const run = await fresh(input.runId, deps);
  if (!run) return NO_RUN;
  const now = deps.now().getTime();
  const status = statusOf(run.meta, run.remote, now);
  if (status === "booked" || status === "confirming") return viewOf(run.meta, run.remote, now);
  // Rules b and c, checked here and once more inside the machine.
  const no = yesRefusal(
    { status, yesBy: run.remote?.yesBy, pressed: run.remote?.pressed, freeTermsFound: run.remote?.summary?.cancellation.found },
    { now, acceptNoFreeCancellation: input.acceptNoFreeCancellation },
  );
  if (no) return { ...viewOf(run.meta, run.remote, now), notConfirmed: no };
  if ((await deps.credits()) === 0) return { ...viewOf(run.meta, run.remote, now), notConfirmed: "The team's prepaid wallet in CREEM is empty, and a confirmed run costs 1 credit. Nothing was sent." };

  await sendCmd(run.meta, { do: "confirm", token: run.meta.confirmToken, acceptNoFreeCancellation: input.acceptNoFreeCancellation === true }, deps.machines);
  await deps.store.log({ kind: "owner", doorId: run.meta.doorId, text: `Booking run: the guest said yes, the browser presses the final button on ${run.meta.site}` }).catch(() => {});
  await watch(run.meta.id, ["needs_your_yes", "confirming"], 45_000, deps.machines, [], deps.limits);
  const after = (await getMeta(run.meta.id)) ?? run.meta;
  const remote = await getRemote(run.meta.id);
  if (remote?.status === "booked") {
    await deps.store.log({ kind: "wallet", doorId: after.doorId, text: `Booking run confirmed on ${after.site}. ${after.credit?.note ?? ""}`.trim() }).catch(() => {});
  }
  return viewOf(after, remote, deps.now().getTime());
}

export async function cancelBookingRun(input: z.infer<typeof CancelRunInput>, deps: ActDeps = defaultDeps()) {
  if (!teamOnly(input.pass, deps.env, deps.now())) return { status: "private_testing" as const, message: PRIVATE };
  const run = await fresh(input.runId, deps);
  if (!run) return NO_RUN;
  const now = deps.now().getTime();
  const status = statusOf(run.meta, run.remote, now);
  if (status === "booked") {
    const view = viewOf(run.meta, run.remote, now);
    return {
      ...view,
      nextStep:
        "This run already sent the booking, so stopping the browser cancels nothing. Give the user confirmation.howToCancel: the business's own cancel link when there is one, otherwise they contact the business directly. Findland did not cancel anything.",
    };
  }
  if (TERMINAL.has(status)) return viewOf(run.meta, run.remote, now);
  const meta = { ...run.meta, cancelled: true };
  await saveMeta(meta);
  if (meta.machineId) await sendCmd(meta, { do: "cancel" }, deps.machines).catch(() => {});
  await finish(meta, deps.machines, deps.limits);
  const pressed = run.remote?.pressed === true;
  return {
    ...viewOf((await getMeta(meta.id)) ?? meta, await getRemote(meta.id), deps.now().getTime()),
    nextStep: pressed
      ? "The browser was closed, but the final button had already been pressed. The request may have reached the business: tell the user to check with the business."
      : "The browser was closed. Nothing was sent.",
  };
}
