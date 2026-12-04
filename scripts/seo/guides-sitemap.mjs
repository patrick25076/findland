// Puts /guides and every published guide into public/sitemap.xml (file mode, one sitemap only).
// Run after changing data/seo/articles: node scripts/seo/guides-sitemap.mjs
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const dir = "data/seo/articles";
const now = Date.now();
const live = readdirSync(dir)
  .filter((f) => f.endsWith(".json"))
  .map((f) => JSON.parse(readFileSync(`${dir}/${f}`, "utf8")))
  .filter((a) => a.status === "published" && a.publishAt && Date.parse(a.publishAt) <= now)
  .sort((a, b) => a.slug.localeCompare(b.slug));
const day = (iso) => iso.slice(0, 10);
const latest = live.map((a) => a.updatedAt).sort().at(-1);

const path = "public/sitemap.xml";
const kept = readFileSync(path, "utf8")
  .split("\n")
  .filter((l) => !l.includes("https://findland.app/guides"));
const lines = live.length
  ? [`  <url><loc>https://findland.app/guides</loc><lastmod>${day(latest)}</lastmod></url>`, ...live.map((a) => `  <url><loc>https://findland.app/guides/${a.slug}</loc><lastmod>${day(a.updatedAt)}</lastmod></url>`)]
  : [];
const at = kept.findIndex((l) => l.includes("</urlset>"));
kept.splice(at, 0, ...lines);
writeFileSync(path, kept.join("\n"));
console.log(`sitemap: /guides and ${live.length} guides`);
