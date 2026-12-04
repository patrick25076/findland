// findland.app/rovaniemi/sitemap.xml: one line per search page. A page is a folder next to this one with a
// route.ts in it, so a new page is listed without anyone editing a shared file. Built once per deploy.
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";

const DIR = path.join(process.cwd(), "src", "app", "rovaniemi");

export function GET() {
  const slugs = readdirSync(DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && /^[a-z0-9-]+$/.test(d.name) && existsSync(path.join(DIR, d.name, "route.ts")))
    .map((d) => d.name)
    .sort();
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${slugs.map((s) => `  <url><loc>https://findland.app/rovaniemi/${s}</loc></url>`).join("\n")}
</urlset>
`;
  return new Response(xml, { headers: { "content-type": "application/xml; charset=utf-8" } });
}
