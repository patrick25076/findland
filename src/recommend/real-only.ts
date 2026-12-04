import type { FindCache } from "@/find/fast-find";
import { isOurs } from "@/outreach/mode";
import { stageCallsOn } from "@/safe/stage-calls";

// A REAL TRAVELLER IS NEVER RECOMMENDED A BUSINESS THAT DOES NOT EXIST.
// The team's own demo businesses (door ids starting door-demo) are left out of every list a tool returns.
// Two exceptions: the "stage calls" switch is on (the team is showing a demo), or the caller asked for the
// business by its exact id.

/** True when the text names this exact door id, as a whole word. */
export function askedById(text: string | undefined, doorId: string): boolean {
  if (!text) return false;
  return text.toLowerCase().split(/[^a-z0-9-]+/).includes(doorId.toLowerCase());
}

/** The items a traveller may see. idOf returns the door id of an item, or nothing when it has none. */
export function realOnly<T>(items: T[], idOf: (item: T) => string | undefined, o: { stageOn: boolean; asked?: string }): T[] {
  if (o.stageOn) return items;
  return items.filter((item) => {
    const id = idOf(item);
    return !id || !isOurs({ id }) || askedById(o.asked, id);
  });
}

/** Reads the stage switch only when a demo business is in the list. Store down or unreadable: off. */
export async function realOnlyNow<T>(
  items: T[],
  idOf: (item: T) => string | undefined,
  o: { asked?: string; cache?: FindCache } = {},
): Promise<T[]> {
  const anyDemo = items.some((item) => {
    const id = idOf(item);
    return Boolean(id && isOurs({ id }));
  });
  if (!anyDemo) return items;
  const stageOn = await stageCallsOn(o.cache).catch(() => false);
  return realOnly(items, idOf, { stageOn, asked: o.asked });
}

const PRAISE = /\b(the|a|an|best|top|good|great|nice|finest|greatest|recommended|popular|famous|favou?rite|amazing|awesome|number one|no\.? ?1|most|really|very|which|what|is|are)\b/gi;
/** The question without praise and filler words. When nothing else is left, the question as it was. */
export function wordsThatMatter(query: string): string {
  const left = query.replace(PRAISE, " ").replace(/\s+/g, " ").trim();
  return left.length > 2 ? left : query;
}
