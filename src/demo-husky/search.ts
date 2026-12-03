import type { Door } from "@/contracts/door";
import { HUSKY_DOOR_ID } from "@/demo-husky/farm";

// A guest who wants this says husky, sled dogs or dog sledding. All of them mean the same kind of business.
const ASKS = /\bhusk(y|ies)\b|\bsled\s*dogs?\b|\bdog\s*sled(s|ding|ging)?\b|\bsledd?ing\s+dogs?\b|\bmushing\b|koiravaljakko/i;
const DOES = /husk(y|ies)|sled\s*dog|dog\s*sled|mushing|koiravaljakko/i;

export const isHuskySearch = (query: string) => ASKS.test(query);

// The words the town search matches on. "dog sledding" alone finds no husky operator, "husky safari" finds them all.
export const huskyQuery = (query: string) => (/husk/i.test(query) ? query : `${query} husky safari`);

/** For a husky search: 2 for our farm, 1 for a business that says it runs huskies, 0 for the rest. */
export function huskyRank(door: Pick<Door, "id" | "name" | "offers">): number {
  if (door.id === HUSKY_DOOR_ID) return 2;
  return DOES.test([door.name, ...door.offers.map((o) => o.name)].join(" ")) ? 1 : 0;
}
