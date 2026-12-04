#!/usr/bin/env node
// Checks one search page before a ship. Rules: docs/SEO-PAGES.md.
//   node scripts/seo/check-page.mjs /rovaniemi/husky-safaris                    build, start, check
//   node scripts/seo/check-page.mjs /rovaniemi/husky-safaris --no-build         start the last build, check
//   node scripts/seo/check-page.mjs /rovaniemi/husky-safaris --base https://findland.app   check the live site
// Exit code 0 when every line says ok, 1 when one says FAIL.
import { spawn, spawnSync } from "node:child_process";

const args = process.argv.slice(2);
const pagePath = args.find((a) => a.startsWith("/"));
const flag = (name) => (args.includes(name) ? (args[args.indexOf(name) + 1] ?? "") : undefined);
if (!pagePath) {
  console.error("Give the page path, for example: node scripts/seo/check-page.mjs /rovaniemi/husky-safaris");
  process.exit(1);
}
const SITE = "https://findland.app";
const MIN_SOURCES = 5;
const port = Number(flag("--port") ?? 4319);
let base = flag("--base")?.replace(/\/$/, "");
const NEVER = ["marketplace", "commission", "platform", "seamless", "operating system", "unlock", "magical", "best-in-class", "world-class"];

let failed = 0;
const line = (ok, what, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"}  ${what}${detail ? `: ${detail}` : ""}`);
};

const get = async (url) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(20_000), redirect: "manual" });
  return { status: r.status, text: await r.text(), robots: r.headers.get("x-robots-tag") ?? "" };
};
const decode = (s) =>
  s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ");
const visible = (html) => decode(html.replace(/<(script|style)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ");

let server;
const stop = () => server && !server.killed && server.kill("SIGTERM");
process.on("exit", stop);

if (!base) {
  if (!args.includes("--no-build")) {
    console.log("Building (about a minute)...");
    const b = spawnSync("pnpm", ["-s", "build"], { stdio: ["ignore", "ignore", "inherit"] });
    line(b.status === 0, "the build is green");
    if (b.status !== 0) process.exit(1);
  }
  server = spawn("pnpm", ["-s", "exec", "next", "start", "-p", String(port)], { stdio: "ignore" });
  base = `http://localhost:${port}`;
  let up = false;
  for (let i = 0; i < 40 && !up; i++) {
    await new Promise((r) => setTimeout(r, 500));
    up = await fetch(base + "/robots.txt", { signal: AbortSignal.timeout(2000) }).then((r) => r.ok, () => false);
  }
  if (!up) {
    line(false, "the site starts", `nothing answered on port ${port}`);
    process.exit(1);
  }
}

console.log(`Checking ${base}${pagePath}`);
const page = await get(base + pagePath).catch((e) => ({ status: 0, text: "", robots: "", error: String(e) }));
line(page.status === 200, "the page answers 200", `status ${page.status}${page.status === 404 ? " (fewer than 5 sourced facts, or no such folder)" : ""}`);
if (page.status !== 200) process.exit(1);
const html = page.text;
const main = html.match(/<main[\s\S]*<\/main>/)?.[0] ?? html;
const text = visible(main);

const title = decode(html.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? "").trim();
line(title.length > 0 && title.length <= 65, "title present, at most 65 characters", `${title.length}: "${title}"`);

const description = decode(html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "").trim();
line(description.length >= 70 && description.length <= 160, "description present, 70 to 160 characters", `${description.length}`);

const canonical = html.match(/<link rel="canonical" href="([^"]*)"/)?.[1] ?? "";
line(canonical === SITE + pagePath, "canonical address", canonical || "missing");

line(!/noindex/i.test(page.robots) && !/<meta[^>]+name="robots"[^>]+noindex/i.test(html), "search engines may index it");

const h1 = main.match(/<h1[\s>]/g)?.length ?? 0;
line(h1 === 1, "one h1", `${h1} found`);

const firstLines = visible(main.match(/<p class="lede">[\s\S]*?<\/p>/)?.[0] ?? "");
line(/\d/.test(firstLines), "the first lines give an answer with a number", firstLines.trim().slice(0, 90));

const reads = [...main.matchAll(/class="fl-source" data-read="([^"]+)"[^>]*>\s*<a href="(https?:\/\/[^"]+)"/g)].filter((m) => !Number.isNaN(Date.parse(m[1])));
const sources = new Set(reads.map((m) => m[2]));
line(sources.size >= MIN_SOURCES, `at least ${MIN_SOURCES} sources, each with the time read`, `${sources.size} source pages, ${reads.length} marks`);
const counted = Number(main.match(/data-facts="(\d+)"/)?.[1] ?? 0);
line(counted >= MIN_SOURCES, `at least ${MIN_SOURCES} sourced facts counted by the page`, `${counted}`);

const dash = (html.match(/—/g) ?? []).length;
line(dash === 0, "no em dash", dash ? `${dash} found` : "");

const used = NEVER.filter((w) => new RegExp(`\\b${w}\\b`, "i").test(`${text} ${title} ${description}`));
line(used.length === 0, "no word from the never use list", used.join(", "));

const hidden = /style="[^"]*(display:\s*none|visibility:\s*hidden|font-size:\s*0|text-indent:\s*-\d{3,})/i.test(main);
line(!hidden, "no hidden text");

const blocks = [...main.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
let ld = [];
let parses = blocks.length > 0;
try {
  ld = blocks.map((b) => JSON.parse(b));
} catch {
  parses = false;
}
line(parses, "structured data is there and parses", `${blocks.length} blocks`);
const flat = JSON.stringify(ld);
line(!/"(aggregateRating|review|reviewRating|starRating|ratingValue)"/.test(flat), "no ratings or reviews in the structured data");
const prices = [...flat.matchAll(/"price":("?)([\d.]+)\1/g)].map((m) => m[2]);
const unseen = prices.filter((p) => !new RegExp(`(^|[^\\d.])${p.replace(".", "\\.")}([^\\d]|$)`).test(text));
line(unseen.length === 0, "every price in the structured data is visible on the page", unseen.length ? `not on the page: ${unseen.join(", ")}` : `${prices.length} prices`);
const names = [...flat.matchAll(/"@type":"Offer","name":"((?:[^"\\]|\\.)*)"/g)].map((m) => JSON.parse(`"${m[1]}"`).split(": ").pop());
const lost = names.filter((n) => !text.includes(n));
line(lost.length === 0, "every offer named in the structured data is visible on the page", lost.slice(0, 3).join(" | "));

line(/href="\/connect"/.test(main), "a link to /connect");
const inner = new Set([...main.matchAll(/href="(\/[a-z][^"#]*)"/g)].map((m) => m[1]).filter((h) => h !== pagePath));
line(inner.size >= 2, "two or more links to other pages of ours", [...inner].join(" "));
const outer = [...main.matchAll(/<a href="https?:\/\/(?!findland\.app)[^"]*"([^>]*)>/g)];
line(outer.every((m) => /nofollow/.test(m[1])), "links to other sites carry rel nofollow", `${outer.length} links`);

const map = await get(base + "/rovaniemi/sitemap.xml").catch(() => ({ status: 0, text: "" }));
line(map.status === 200 && map.text.includes(`<loc>${SITE}${pagePath}</loc>`), "the page is in /rovaniemi/sitemap.xml");

console.log(failed ? `\n${failed} check${failed === 1 ? "" : "s"} failed. Fix and run again.` : "\nAll checks passed.");
stop();
process.exit(failed ? 1 : 0);
