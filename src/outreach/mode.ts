import type { Door } from "@/contracts/door";

export type OutreachMode = "demo" | "live";

// SAFETY SWITCH. Demo is the default and the only mode used today: no real business is phoned, emailed
// or sent a form. Only the exact value "live" leaves demo mode. Anything else, also a typo, stays demo.
export function outreachMode(): OutreachMode {
  return process.env.OUTREACH_MODE?.trim().toLowerCase() === "live" ? "live" : "demo";
}

// The team's own demo businesses. Everything else is a real business.
export function isOurs(door: Pick<Door, "id">): boolean {
  return door.id.startsWith("door-demo");
}

// True when a request for this door must be answered by the team instead of reaching the business.
export function isRedirected(door: Pick<Door, "id">): boolean {
  return outreachMode() === "demo" && !isOurs(door);
}

// DEMO_ALL_CALLS: in demo mode every booking request for a real business is a phone call to the team's test
// phone, whatever was found for the business. On by default in demo mode ("off", "0", "false" or "no" turns
// it off). It can never apply in live mode: there a real number would be dialled.
export function demoAllCalls(): boolean {
  if (outreachMode() !== "demo") return false;
  const v = process.env.DEMO_ALL_CALLS?.trim().toLowerCase();
  return !(v === "off" || v === "0" || v === "false" || v === "no");
}

// True for a real business while the rule is on. The team's own demo businesses keep their own way in, so
// the presenter's "its own web form" switch and the empty wallet refusal still work.
export function isDemoCall(door: Pick<Door, "id">): boolean {
  return demoAllCalls() && !isOurs(door);
}

export function demoNote(door: Pick<Door, "id" | "name">): string | undefined {
  return isRedirected(door)
    ? `demo mode: the request was answered by the Findland team, not sent to ${door.name}`
    : undefined;
}
