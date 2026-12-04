// Second look for sites where the plain read saw no booking system (pages that build themselves in the
// browser, or sites that did not answer us). Keenable fetch gives the page as text plus its links, and the same
// fingerprints are run over them. Read only.
// Run:  node --env-file-if-exists=.env.local --import tsx scripts/engines/keenable-pass.ts [--also form,email,phone]
import { readFileSync, writeFileSync } from "node:fs";
import { Keenable } from "keenable";
import { printsIn, site, type Saved } from "./scan";

const args = process.argv.slice(2);
const also = args.includes("--also") ? args[args.indexOf("--also") + 1].split(",") : [];
const OUT = "data/towns/rovaniemi.engines.json";
const keenable = new Keenable({ clientSource: "findland", timeoutMs: 40_000, maxRetries: 1 });

async function main() {
  const saved: Saved = JSON.parse(readFileSync(OUT, "utf8"));
  const todo = Object.entries(saved.doors).filter(([, r]) => ["unknown", "unreadable", ...also].includes(r.engine) && /^https?:/.test(r.website));
  const byUrl = new Map<string, string[]>();
  for (const [id, r] of todo) {
    const u = new URL(r.website);
    u.hash = "";
    const key = u.toString().replace(/\/+$/, "");
    byUrl.set(key, [...(byUrl.get(key) ?? []), id]);
  }
  const urls = [...byUrl.keys()];
  console.log(`${todo.length} operators, ${urls.length} pages to read through Keenable`);
  let upgraded = 0;
  for (let i = 0; i < urls.length; i += 10) {
    const batch = urls.slice(i, i + 10);
    const started = performance.now();
    let pages;
    try {
      pages = (await keenable.fetch(batch, { maxChars: 30_000, links: 300 })).results;
      console.log(`[keenable] fetch ${batch.length} pages ${Math.round(performance.now() - started)}ms ok`);
    } catch (e) {
      console.log(`[keenable] fetch ${batch.length} pages ${Math.round(performance.now() - started)}ms error ${(e as Error).message}`);
      continue;
    }
    for (const [n, p] of pages.entries()) {
      const ids = byUrl.get(batch[n]) ?? byUrl.get(p.url.replace(/\/+$/, "")) ?? [];
      if (p.error || !ids.length) continue;
      const text = `${p.content ?? ""}\n${(p.links ?? []).map((l) => `[${l.text ?? ""}](${l.url})`).join("\n")}`;
      let own = "";
      try {
        own = site(new URL(p.url).host);
      } catch {
        continue;
      }
      const hits = printsIn(text, p.url, own).sort((a, b) => a.print.rank - b.print.rank || b.count - a.count);
      if (!hits.length) continue;
      const top = hits[0];
      for (const id of ids) {
        const old = saved.doors[id];
        saved.doors[id] = {
          ...old,
          engine: top.print.engine,
          engineName: top.print.name,
          bookUrl: top.url,
          ids: top.ids,
          evidence: top.evidence,
          sourceUrl: p.url,
          readAt: new Date().toISOString(),
          pagesRead: [...new Set([...old.pagesRead, p.url])],
          also: hits.slice(1).map((h) => ({ engine: h.print.engine, engineName: h.print.name, url: h.url, evidence: h.evidence, sourceUrl: h.sourceUrl })),
          note:
            (top.print.rank === 3 ? `Only a link to ${top.print.name} was seen, no booking system of its own. ` : "") +
            "Seen in the page's text and links as read through Keenable, not in the page source.",
        };
        if (!saved.doors[id].also?.length) delete saved.doors[id].also;
        upgraded += 1;
        console.log(`[pass] ${old.name}: ${old.engineName} -> ${top.print.name} ${top.url}`);
      }
    }
  }
  saved.updatedAt = new Date().toISOString();
  writeFileSync(OUT, JSON.stringify(saved, null, 1) + "\n");
  console.log(`${upgraded} of ${todo.length} now have a system`);
}

main();
