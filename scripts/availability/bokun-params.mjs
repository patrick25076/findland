// Which address parameters does the Bokun hosted booking page read? Downloads its scripts and prints the names.
const page = await (await fetch(process.argv[2])).text();
const scripts = [...page.matchAll(/src="([^"]+\.js[^"]*)"/g)].map((m) => new URL(m[1], process.argv[2]).href);
console.log(scripts.join("\n"));
const names = new Map();
for (const s of scripts) {
  const js = await (await fetch(s)).text().catch(() => "");
  for (const re of [/(?:searchParams|query|params|queryParams|urlParams)\.get\(["']([a-zA-Z_]+)["']\)/g, /(?:query|queryParams|urlParams|parsedQuery|qs)\.([a-zA-Z_]{3,30})\b/g, /getParameterByName\(["']([a-zA-Z_]+)["']/g, /[?&]([a-zA-Z]{3,24})=["'`]?\s*\+/g]) {
    for (const m of js.matchAll(re)) names.set(m[1], (names.get(m[1]) ?? 0) + 1);
  }
  await new Promise((r) => setTimeout(r, 500));
}
console.log([...names.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${v}`).join(" "));
