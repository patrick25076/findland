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

export function demoNote(door: Pick<Door, "id" | "name">): string | undefined {
  return isRedirected(door)
    ? `demo mode: the request was answered by the Findland team, not sent to ${door.name}`
    : undefined;
}
