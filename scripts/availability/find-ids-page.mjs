// Prints the booking widget ids found on the given pages (one GET each, 2 seconds apart per call).
// node scripts/availability/find-ids-page.mjs <page> [<page> ...]
const headers = { "User-Agent": "FindlandBot/0.1 (+https://findland.app; read only availability check)" };
const uniq = (xs) => [...new Set(xs)];
for (const url of process.argv.slice(2)) {
  let html = "";
  try {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(15000), redirect: "follow" });
    html = res.ok ? await res.text() : `HTTP ${res.status}`;
  } catch (e) {
    html = String(e.message);
  }
  console.log(url, "|", html.length, "bytes");
  console.log("  bokun channels:", uniq([...html.matchAll(/(?:bookingChannelUUID=|online-sales\/|bookingChannelId["']?\s*[:=]\s*["'])([0-9a-f]{8}-[0-9a-f-]{27})/gi)].map((m) => m[1].toLowerCase())).join(" ") || "-");
  console.log("  bokun tours:", uniq([...html.matchAll(/(?:experience|experience-calendar|product-list)\/(\d+)/gi)].map((m) => m[1])).slice(0, 12).join(" ") || "-");
  console.log("  fareharbor:", uniq([...html.matchAll(/fareharbor\.com\/(?:embeds\/(?:book|script\/[a-z-]+|calendar)|api\/v1\/companies)\/([a-z0-9-]+)\//gi)].map((m) => m[1])).join(" ") || "-");
  console.log("  johku:", uniq([...html.matchAll(/https?:\/\/([a-z0-9-]+)\.johku\.com/gi)].map((m) => m[1])).join(" ") || "-");
  console.log("  inner pages:", uniq([...html.matchAll(/href="([^"#]+)"/g)].map((m) => m[1])).filter((u) => /book|varaa|tour|safari|activit|experience|product/i.test(u) && !/\.(jpg|png|css|js)/.test(u)).slice(0, 6).join(" "));
  await new Promise((r) => setTimeout(r, 2000));
}
