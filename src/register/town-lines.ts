import type { Fact } from "@/contracts/fact";
import { REGISTERED, keepRegistered } from "@/register/line";
import rovaniemi from "../../data/towns/rovaniemi.json";

// The register answer is stored once, on the door in the town file. Copies of that door made elsewhere
// (the shared store, the merged map file) may be older than the answer, so they take the line from here.
const lines = new Map<string, Fact>();
for (const door of rovaniemi.doors) {
  const line = door.facts.find((f) => f.about === REGISTERED);
  if (line) lines.set(door.id, line);
}

export function withTownLine<D extends { id: string; facts: Fact[] }>(door: D): D {
  const line = lines.get(door.id);
  return line ? { ...door, facts: keepRegistered(door.facts, [line]) } : door;
}
