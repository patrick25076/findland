// Live checks for the second round: no room (next days and other tours), Johku, FareHarbor exact total,
// FareHarbor with a browser. node scripts/availability/prove-live2.mjs [site]
const site = process.argv[2] ?? "https://findland.app";
const post = async (body) => {
  const t = Date.now();
  const res = await fetch(`${site}/api/availability`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(40000) });
  return { http: res.status, s: ((Date.now() - t) / 1000).toFixed(1), r: await res.json() };
};
const line = (label, { http, s, r }) =>
  console.log(
    `${label}: HTTP ${http} ${s}s | ${r.businessName} (${r.system}) "${r.offer?.name ?? ""}" | ${r.status} available=${r.available} | ${r.note} | ${r.total !== undefined ? `€${r.pricePerPerson} each, €${r.total} total` : (r.priceNote ?? "no price")} | alternatives=${(r.alternatives ?? []).map((a) => `${a.what} ${a.date} ${a.times.join("/")}`).join("; ") || "-"} | readBy=${r.readBy} ${r.screenshotUrl ?? ""}\n`,
  );
const cases = JSON.parse(process.env.CASES ?? "null") ?? [
  ["No room", { businessId: "door-sunnysafari-fi", date: "2026-12-24", people: 12, offer: "chasing aurora with photographer" }],
  ["Johku", { businessId: "door-lupland-fi", date: "2026-12-16", people: 2, offer: "northern lights hunting" }],
  ["Johku closed day", { businessId: "door-saunaborealis-fi", date: "2026-12-16", people: 2, offer: "winter sauna ice dip" }],
  ["FareHarbor total", { businessId: "door-laplandwelcome-fi", date: "2026-12-07", people: 3, offer: "auroras northern lights rovaniemi" }],
];
for (const [label, body] of cases) line(label, await post(body));

if (!process.env.NO_BROWSER) {
  const first = await post({ businessId: "door-arcticattitude-com", date: "2026-12-07", people: 2, offer: "5km husky sledding tour", useBrowser: true });
  line("FareHarbor browser start", first);
  const t0 = Date.now();
  for (let i = 0; i < 14 && first.r.status === "checking"; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    const r = await (await fetch(`${site}/api/availability?checkId=${first.r.checkId}`)).json();
    if (r.status !== "checking") {
      line(`FareHarbor browser after ${((Date.now() - t0) / 1000).toFixed(0)}s`, { http: 200, s: String(r.seconds), r });
      if (r.screenshotUrl) {
        const shot = await fetch(r.screenshotUrl);
        console.log(`screenshot: HTTP ${shot.status} ${shot.headers.get("content-type")} ${(await shot.arrayBuffer()).byteLength} bytes`);
      }
      break;
    }
  }
}
