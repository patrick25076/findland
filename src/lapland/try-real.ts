// Run: ./node_modules/.bin/tsx src/lapland/try-real.ts levi
// Asks fastFind the questions of tasks/lap1.md against the real town file, with fakes for the rest.
import { FakeStore } from "@/fakes/fake-store";
import { fastFind } from "@/find/fast-find";

const cache = { getCached: async () => null, setCached: async () => {} };
const builder = { find: async () => [], build: async () => { throw new Error("no"); } };
const key = process.argv[2] ?? "levi";
const questions: [string, string | undefined][] = JSON.parse(process.argv[3] ?? '[["husky safari","Levi"],["ski rental","Kittila"],["restaurant",null],["taxi airport transfer","Levi"],["northern lights tour in Levi",null]]');
async function main() {
  for (const [query, town] of questions) {
    const r = await fastFind({ query: query + (town === null && query.includes(key) ? "" : ""), town: town ?? undefined }, { store: new FakeStore() as never, doorBuilder: builder as never, cache });
    const top = r.sort((a, b) => b.score - a.score).slice(0, 5).map((f) => `${f.door.name} [${f.score}]`);
    console.log(`${query} | ${town ?? "-"} -> ${r.length}: ${top.join("; ")}`);
  }
}
main();
