// Lists the monthly copies Keenable Time Machine keeps for each url in a text file. Free.
// Run: node --env-file=.env.local scripts/prices/versions.mjs <urls.txt> <out.json>
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { sleep, versions } from "./tm.mjs";

const [urlsFile, out] = process.argv.slice(2);
const from = "2024-11-01T00:00:00Z";
const done = existsSync(out) ? JSON.parse(readFileSync(out, "utf8")) : {};
const urls = readFileSync(urlsFile, "utf8").split("\n").map((s) => s.trim()).filter(Boolean);
for (const url of urls) {
  if (done[url]) continue;
  try {
    done[url] = await versions(url, from);
  } catch (e) {
    console.error(url, String(e));
    continue;
  }
  writeFileSync(out, JSON.stringify(done, null, 1));
  await sleep(300);
}
for (const [url, v] of Object.entries(done)) {
  console.log(String(v.length).padStart(3), (v[0] ?? "").slice(0, 7), (v.at(-1) ?? "").slice(0, 7), url);
}
