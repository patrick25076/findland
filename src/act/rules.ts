import { isTeamPass } from "@/safety/team-pass";

// THE RULES OF A BOOKING RUN (task act1, 4 December). This is the one path in Findland that may send
// something to a real business, so every rule is a small function here with a test in src/safety/act-rules.test.ts.
//
// a) team only: nothing starts without a valid team pass (TEAM_PASSES)
// b) the final button is pressed only after confirm_booking_run for that exact run, within 10 minutes
// c) no free cancellation or pay later wording on the page: the yes must say the human saw that
// d) never a card, a password or a saved card page (browser/boat/act-guard.ts, inside the machine)
// e) only the guest details of this chat, kept nowhere, never in a log line
// f) only sites on the owner's approved list, which starts empty
// g) no stealth, no solving of bot checks: the run stops and the human takes over
// h) one run at a time, 40 a day, 4 minutes of browser time each

export const YES_SECONDS = 10 * 60;
export const DRIVE_SECONDS = 4 * 60;
export const RUNS_PER_DAY = 40;
/** The machine lives for the browser time, the wait for the yes and a margin, then boat stops it by itself. */
export const MACHINE_SECONDS = DRIVE_SECONDS + YES_SECONDS + 120;

type Env = Record<string, string | undefined>;

/** Our own demo pages. No real business is behind them, so they need no approval. */
const OWN_PAGES = ["https://findland.app/hankikoira-husky-farm"];

export const hostOf = (url: string): string => {
  try {
    const u = new URL(url);
    return u.protocol === "https:" ? u.hostname.toLowerCase().replace(/^www\./, "") : "";
  } catch {
    return "";
  }
};

/**
 * ACT_ALLOWED_SITES: the sites the owner approved for booking runs, comma separated host names
 * (for example "getyourguide.com,booking.com"). Empty or missing means no real site at all.
 */
export function approvedSites(env: Env = process.env): string[] {
  return (env.ACT_ALLOWED_SITES ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, ""))
    .filter((s) => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(s));
}

export type SiteVerdict = { ok: true; own: boolean; host: string } | { ok: false; host: string; why: string };

/** May a booking run open this page? Our own demo page, or a site on the owner's list. Everything else is refused. */
export function siteVerdict(url: string, env: Env = process.env): SiteVerdict {
  const host = hostOf(url);
  if (!host) return { ok: false, host, why: "The booking page has no https address we can open." };
  if (OWN_PAGES.some((p) => url === p || url.startsWith(`${p}/`) || url.startsWith(`${p}?`) || url.startsWith(`${p}#`))) return { ok: true, own: true, host };
  if (host === "findland.app" || host.endsWith(".findland.app")) return { ok: false, host, why: "Only the demo farm page of Findland can be booked this way." };
  const list = approvedSites(env);
  // The exact host only (with or without www). A subdomain of an approved site is another site.
  if (list.includes(host)) return { ok: true, own: false, host };
  return { ok: false, host, why: `${host} is not on the list of sites the owner approved for booking runs.` };
}

/** ACT_OPEN_UNTIL: an ISO time. Before it the pass is not asked for. Not a time, past, or more than 24 hours ahead counts as not set. */
export function openNow(env: Env = process.env, now: Date = new Date()): boolean {
  const raw = env.ACT_OPEN_UNTIL?.trim();
  if (!raw) return false;
  const until = Date.parse(raw);
  if (!Number.isFinite(until)) return false;
  const ahead = until - now.getTime();
  return ahead > 0 && ahead <= 24 * 3600 * 1000;
}

/** Inside the window book_for_me takes a call without the pass only when the guest name starts with this word (ACT_OPEN_GUEST, default Patrick). */
export function bookAllowed(pass: unknown, guestName: unknown, env: Env = process.env, now: Date = new Date()): boolean {
  if (isTeamPass(pass, env)) return true;
  if (!openNow(env, now)) return false;
  const want = (env.ACT_OPEN_GUEST?.trim() || "Patrick").toLowerCase();
  const first = String(guestName ?? "").trim().split(/\s+/)[0]?.toLowerCase();
  return first === want;
}

/** Rule a. The pass is checked by sec1's function. Without it nothing real happens, unless the owner opened tonight with ACT_OPEN_UNTIL. */
export const teamOnly = (pass: unknown, env: Env = process.env, now: Date = new Date()): boolean => isTeamPass(pass, env) || openNow(env, now);

export type YesFacts = {
  status: string;
  yesBy?: number;
  pressed?: boolean;
  freeTermsFound?: boolean;
};

/**
 * Rules b and c. Why the final button may not be pressed for this run now, or null when it may.
 * acceptNoFreeCancellation is the human's own word that they saw the page shows no free cancellation.
 */
export function yesRefusal(run: YesFacts, opts: { now: number; acceptNoFreeCancellation?: boolean }): string | null {
  if (run.pressed) return "The final button of this run was already pressed. It is never pressed twice.";
  if (run.status !== "needs_your_yes") return `This run is not waiting for a yes (it is "${run.status}").`;
  if (!run.yesBy || opts.now > run.yesBy) return "The 10 minutes for the yes are over, so nothing was sent. Start a new run.";
  if (run.freeTermsFound !== true && opts.acceptNoFreeCancellation !== true) {
    return (
      "The page does not show free cancellation, reserve now and pay later, or pay at the property. Tell the user that plainly, with what the page does say. " +
      "Only if they still say yes, call confirm_booking_run again with acceptNoFreeCancellation true."
    );
  }
  return null;
}

/** Every guest detail as plain strings, for taking them out of any text that is kept. */
export function guestStrings(guest: { name?: string; email?: string; phone?: string; hotel?: string; notes?: string }): string[] {
  const parts = [guest.name, guest.email, guest.phone, guest.hotel, guest.notes].filter((v): v is string => Boolean(v && v.trim().length >= 2)).map((v) => v.trim());
  const nameParts = (guest.name ?? "").split(/\s+/).filter((p) => p.length >= 3);
  return [...parts, ...nameParts];
}

export const helsinkiDay = (now = new Date()) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Helsinki" }).format(now);

/** The daily cap. ACT_RUNS_PER_DAY can lower it, never raise it above 40. */
/** The approved target every team booking goes to while this is set (a door id of a checked tour), or null when unset. */
export function demoRedirect(env: Env = process.env): string | null {
  return env.ACT_DEMO_REDIRECT?.trim() || null;
}

export function runsPerDay(env: Env = process.env): number {
  const n = Number(env.ACT_RUNS_PER_DAY);
  return Number.isInteger(n) && n >= 0 && n <= RUNS_PER_DAY ? n : RUNS_PER_DAY;
}

/** Our own address, for the watch link and the start of a run. */
export function appUrl(env: Env = process.env): string {
  const set = env.APP_URL?.trim();
  if (set) return set.replace(/\/+$/, "");
  const prod = env.VERCEL_PROJECT_PRODUCTION_URL;
  return prod ? `https://${prod}` : `http://localhost:${env.PORT ?? 3000}`;
}
