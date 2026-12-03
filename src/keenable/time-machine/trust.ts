import type { Door } from "@/contracts/door";
import { timeMachine, type TimeMachine } from "@/keenable/time-machine/time-machine";

export type Trust = { url: string; oldest: string; copies: number; line: string };

export function monthName(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(iso));
}

/** "On the web since at least July 2025, 8 copies kept." Null with fewer than 2 copies or on any error. */
export async function trustFor(url: string, tm: TimeMachine = timeMachine()): Promise<Trust | null> {
  let versions: string[];
  try {
    versions = await tm.versions(url);
  } catch {
    return null;
  }
  if (versions.length < 2) return null;
  const oldest = versions[versions.length - 1];
  return {
    url,
    oldest,
    copies: versions.length,
    line: `On the web since at least ${monthName(oldest)}, ${versions.length} copies kept.`,
  };
}

export async function trustForDoor(door: Door, tm: TimeMachine = timeMachine()): Promise<Trust | null> {
  return door.website ? trustFor(door.website, tm) : null;
}
