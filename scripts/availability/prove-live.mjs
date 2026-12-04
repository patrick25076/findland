// Runs the checks against the live site: one fast read per system, a group on FareHarbor, one browser visit.
// node scripts/availability/prove-live.mjs [site]
const site = process.argv[2] ?? "https://findland.app";
const post = async (body) => {
  const t = Date.now();
  const res = await fetch(`${site}/api/availability`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(40000) });
  return { http: res.status, s: ((Date.now() - t) / 1000).toFixed(1), r: await res.json() };
};
const line = (label, { http, s, r }) =>
  console.log(`${label}: HTTP ${http} ${s}s | ${r.status} available=${r.available} | ${r.note} | ${r.total !== undefined ? `€${r.total}` : (r.priceNote ?? "").split(". ")[0]} | readBy=${r.readBy} ${r.screenshotUrl ?? ""}`);

line("Bokun", await post({ businessId: "door-polarmax-fi", date: "2026-12-08", people: 2, offer: "northern lights snowmobile safari" }));
line("FareHarbor 2", await post({ businessId: "door-66arcticadventures-fi", date: "2026-12-07", people: 2, offer: "snowmobile" }));
line("FareHarbor 6", await post({ businessId: "door-arcticattitude-com", date: "2026-12-07", people: 6, offer: "5km husky sledding tour" }));

const first = await post({ businessId: "door-sunnysafari-fi", date: "2026-12-12", people: 3, offer: "chasing aurora with photographer", useBrowser: true });
line("Browser start", first);
const t0 = Date.now();
for (let i = 0; i < 12 && first.r.checkId; i++) {
  await new Promise((r) => setTimeout(r, 5000));
  const r = await (await fetch(`${site}/api/availability?checkId=${first.r.checkId}`)).json();
  if (r.status !== "checking") {
    line(`Browser after ${((Date.now() - t0) / 1000).toFixed(0)}s`, { http: 200, s: String(r.seconds), r });
    if (r.screenshotUrl) {
      const shot = await fetch(r.screenshotUrl);
      console.log(`screenshot: HTTP ${shot.status} ${shot.headers.get("content-type")} ${(await shot.arrayBuffer()).byteLength} bytes`);
    }
    break;
  }
}
