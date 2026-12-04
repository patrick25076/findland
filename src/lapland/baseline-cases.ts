import type { DoorBuilder } from "@/contracts/door-builder";
import { FakeStore } from "@/fakes/fake-store";
import { fastFind, type FindCache } from "@/find/fast-find";

export const BASELINE_CASES: { query: string; town?: string }[] = [
  { query: "husky safari", town: "Rovaniemi" },
  { query: "restaurant", town: "Rovaniemi" },
  { query: "plumber" },
  { query: "sauna" },
  { query: "reindeer farm Rovaniemi" },
];

export async function runCase(c: { query: string; town?: string }) {
  const doorBuilder: DoorBuilder = {
    build: async () => {
      throw new Error("no");
    },
    find: async () => [],
  };
  const cache: FindCache = { getCached: async () => null, setCached: async () => {} };
  const found = await fastFind(c, { store: new FakeStore(), doorBuilder, cache });
  return found.map((f) => ({ id: f.door.id, score: f.score }));
}
