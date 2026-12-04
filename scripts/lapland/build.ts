// Put one Lapland town together: OpenStreetMap places (scripts/town/osm.ts), businesses read from their own
// websites (scripts/lapland/operators.ts) and the company register (scripts/lapland/prh.ts) become one file,
// data/towns/<key>.merged.json, in the shape of rovaniemi.merged.json. Every fact keeps the page it came from.
// Run: ./node_modules/.bin/tsx scripts/lapland/build.ts levi
// OpenStreetMap contributors (ODbL). Finnish Patent and Registration Office (PRH), CC BY 4.0.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import type { Door } from "@/contracts/door";
import type { Fact } from "@/contracts/fact";
import { laplandTown } from "@/lapland/towns";
import { TownSchema, type TownDoor } from "@/town/town";

const t = laplandTown(process.argv[2]);
if (!t) {
  console.error("Usage: build.ts <town key>");
  process.exit(1);
}
const key = t.key;

type Prh = { businessId: string; name: string; tradeNames?: string[]; line: string; lineText?: string; form?: string; formCode?: string; website?: string; address?: string; registered?: string };
const latest = (dir: string, prefix: string) => {
  const f = existsSync(dir) ? readdirSync(dir).filter((x) => x.startsWith(prefix) && x.endsWith(".json")).sort().pop() : undefined;
  return f ? `${dir}/${f}` : undefined;
};
const osmPath = `data/lapland/${key}.osm.json`;
const sitesPath = `data/lapland/${key}.sites.json`;
const prhPath = latest("data/prh", `${key}-prh-`);
const osmDoors: TownDoor[] = existsSync(osmPath) ? JSON.parse(readFileSync(osmPath, "utf8")).doors : [];
const sites: Record<string, { door?: Door }> = existsSync(sitesPath) ? JSON.parse(readFileSync(sitesPath, "utf8")) : {};
const prh: { readAt: string; companies: Prh[] } = prhPath ? JSON.parse(readFileSync(prhPath, "utf8")) : { readAt: new Date().toISOString(), companies: [] };

const dropped: Record<string, number> = {};
const drop = (why: string) => (dropped[why] = (dropped[why] ?? 0) + 1);

// Places OpenStreetMap draws that a traveller does not book or visit as a business.
const NOT_FOR_TRAVELLERS =
  /^(parking|playground|doctors|school|nature reserve|park|water utility|place of worship|fire station|waste basket|pharmacy|clinic|estate agent|marketplace|disc golf course|dentist|hairdresser|car repair|plumber|bank|atm|post office|kindergarten|library|townhall|veterinary|social facility|community centre|police|toilets|bench|recycling|charging station|bicycle parking|fuel|car wash|lawyer|accountant|office|company|insurance|funeral directors|coworking|childcare|bus station|shelter|picnic site|information|viewpoint|artwork|newspaper|parking space|slipway|dog parking|pet grooming shop|theatre|kiosk|supermarket|convenience)$/i;

const hostOf = (u?: string) => {
  try {
    return u ? new URL(u).hostname.toLowerCase().replace(/^www\./, "") : undefined;
  } catch {
    return undefined;
  }
};
const SHARED = /(^|\.)(facebook\.com|instagram\.com|booking\.com|airbnb\.[a-z.]+|tripadvisor\.[a-z.]+|google\.com|linktr\.ee|wixsite\.com|bokun\.io|levi\.fi|yllas\.fi)$/;
const hostKey = (u?: string) => {
  const h = hostOf(u);
  return h && !SHARED.test(h) ? h : undefined;
};
const norm = (n: string) =>
  n
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/\b(oy|ab|ky|tmi|ltd|ry|levi|kittila|yllas|ravintola|restaurant|the|and|hotel|cafe)\b/g, " ")
    .replace(/[^a-z0-9]+/g, "");
const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);

// A spot near the centre for a business with no place on the map. Fixed by its id, so a rerun does not move it.
function nearCentre(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const angle = ((h % 360) * Math.PI) / 180;
  const r = 150 + ((h >> 8) % 450);
  return {
    lat: t!.centre.lat + (r * Math.sin(angle)) / 111320,
    lng: t!.centre.lng + (r * Math.cos(angle)) / (111320 * Math.cos((t!.centre.lat * Math.PI) / 180)),
  };
}

const KIND_RULES: [RegExp, string][] = [
  [/husky|sled dog|dog sledd|koiravaljakko/i, "husky safari"],
  [/reindeer|poro(ajelu|tila|safari)/i, "reindeer farm"],
  [/northern lights|aurora|revontul/i, "northern lights tour"],
  [/snowmobile|moottorikelkka|snow ?scooter/i, "snowmobile tour"],
  [/taxi|taksi|transfer|shuttle|minibus/i, "taxi"],
  [/ski (rental|rent|school|shop)|suksi|snowboard rent|equipment rental|gear rental/i, "ski rental"],
  [/igloo|glass (hut|cabin|house)|aurora cabin/i, "igloo"],
  [/sauna/i, "sauna"],
  [/ice fishing|pilkki|snowshoe|fatbike|fat bike|e-bike|hiking|guided|safari|tour|retki/i, "tour office"],
  [/hotel|hostel|lodge|apartment|cabin|cottage|chalet|villa|mökki|majoitus|resort|camping|camp/i, "guesthouse"],
  [/restaurant|ravintola|bistro|grill|pizzeria|bar |pub|cafe|café|kahvila/i, "restaurant"],
];
function kindFrom(text: string, fallback?: string) {
  // The word that appears most often decides; a tie goes to the earlier rule.
  let best: string | undefined;
  let most = 0;
  // The first eight rules name an activity; the last three are general words and count only when no activity word is there.
  for (const pass of [KIND_RULES.slice(0, 8), KIND_RULES.slice(8)]) {
    for (const [re, k] of pass) {
      const n = (text.match(new RegExp(re.source, "gi")) ?? []).length;
      if (n > most) {
        most = n;
        best = k;
      }
    }
    if (best) break;
  }
  return best ?? fallback ?? "business";
}

type Work = { door: TownDoor };
const doors = new Map<string, Work>();
const byHost = new Map<string, string>();
const byName = new Map<string, string>();
const index = (w: Work) => {
  const h = hostKey(w.door.website);
  if (h) byHost.set(h, w.door.id);
  byName.set(norm(w.door.name), w.door.id);
};

// 1. businesses read from their own websites
// The resort's own marketing site is a guide, not a business. Housing companies are not businesses a guest books.
const GUIDE_HOST = /(^|\.)(levi\.fi|yllas\.fi|voog\.com)$/;
const HOUSING = /^(asunto|as|kiinteistö|kiinteisto|bostads)\s*oy\b/i;
for (const [host, e] of Object.entries(sites)) {
  const d = e.door;
  if (!d) continue;
  if (GUIDE_HOST.test(host) || HOUSING.test(d.name)) {
    drop("a resort guide site or a housing company, not a business a guest books");
    continue;
  }
  // A business whose own address is in another town (a Rovaniemi operator that also drives to Levi) is not this town's.
  const fold = (x: string) => x.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");
  const here = [t.name, t.municipality, ...t.aliases].map(fold);
  const seat = d.facts.find((f) => f.about === "town")?.value;
  const area = d.facts.find((f) => f.about === "area")?.value ?? "";
  if (seat && !here.some((n) => fold(seat).includes(n)) && !here.some((n) => fold(area).includes(n))) {
    drop(`its own address is in ${seat.slice(0, 30)}, not ${t.name}`);
    continue;
  }
  const id = `door-${key}-${slug(host)}`;
  const kind = kindFrom([d.name, ...d.offers.map((o) => o.name), host].join(" "));
  const door = {
    ...d,
    id,
    town: t.name,
    municipality: t.municipality,
    kind,
    ...nearCentre(id),
    placed: "near-centre",
    source: "keenable",
    facts: d.facts.filter((f) => f.about !== "logo" && f.about !== "image"),
  } as TownDoor;
  const w = { door };
  doors.set(id, w);
  index(w);
}

// 2. OpenStreetMap places: joined with a website business by host or name, else added
let osmJoined = 0;
for (const o of osmDoors) {
  if (NOT_FOR_TRAVELLERS.test(o.kind)) {
    drop(`OpenStreetMap place is not a traveller business (${o.kind})`);
    continue;
  }
  const hit = (hostKey(o.website) && byHost.get(hostKey(o.website)!)) || byName.get(norm(o.name));
  if (hit) {
    const w = doors.get(hit)!;
    const extra = o.facts.filter((f) => f.about === "lat" || f.about === "lng" || ((f.about === "phone" || f.about === "hours") && !w.door[f.about]));
    w.door = { ...w.door, phone: w.door.phone ?? o.phone, hours: w.door.hours ?? o.hours, lat: o.lat, lng: o.lng, placed: "osm", source: "keenable+osm", facts: [...w.door.facts, ...extra] };
    osmJoined++;
    continue;
  }
  const id = `door-${key}-osm-${o.id.replace(/^door-osm-/, "")}`;
  const w = { door: { ...o, id, kind: o.kind, town: t.name, municipality: t.municipality } as TownDoor };
  doors.set(id, w);
  index(w);
}

// 3. the company register: a matching company gets the "registered" line; a company with a website of its own is added
const regFact = (c: Prh): Fact | undefined => {
  const year = c.registered?.slice(0, 4);
  return year
    ? { about: "registered", value: `Registered company since ${year}, status active. Business ID ${c.businessId}`, sourceUrl: `https://tietopalvelu.ytj.fi/yritys/${c.businessId}`, readAt: prh.readAt }
    : undefined;
};
let prhJoined = 0;
let prhAdded = 0;
for (const c of prh.companies) {
  const names = [c.name, ...(c.tradeNames ?? [])];
  const hit = (hostKey(c.website) && byHost.get(hostKey(c.website)!)) || names.map((n) => byName.get(norm(n))).find(Boolean);
  const src = `https://tietopalvelu.ytj.fi/yritys/${c.businessId}`;
  if (hit) {
    const w = doors.get(hit)!;
    const f = regFact(c);
    const addr = c.address ? [{ about: "address", value: c.address, sourceUrl: src, readAt: prh.readAt } as Fact] : [];
    w.door = { ...w.door, facts: [...w.door.facts, ...(f ? [f] : []), ...addr] };
    prhJoined++;
    continue;
  }
  if (!c.website) {
    drop("register company with no website, phone or email we can source");
    continue;
  }
  // A sole trader is a private person's business: kept only when it runs its own website, and never with a personal contact.
  const name = (c.tradeNames?.[0] ?? c.name).trim();
  const id = `door-${key}-${slug(hostKey(c.website) ?? `${name}-${c.businessId}`)}`;
  if (doors.has(id)) continue;
  const website = /^https?:\/\//i.test(c.website) ? c.website : `https://${c.website}`;
  try {
    new URL(website);
  } catch {
    drop("register company with an unreadable website address");
    continue;
  }
  const f = regFact(c);
  const kind = kindFrom(`${name} ${c.lineText ?? ""}`, c.line.startsWith("55") ? "guesthouse" : c.line.startsWith("56") ? "restaurant" : c.line.startsWith("79") ? "tour office" : "business");
  const facts: Fact[] = [
    { about: "name", value: name, sourceUrl: src, readAt: prh.readAt },
    { about: "kind", value: c.lineText ?? kind, sourceUrl: src, readAt: prh.readAt },
    { about: "website", value: website, sourceUrl: src, readAt: prh.readAt },
    ...(c.address ? [{ about: "address", value: c.address, sourceUrl: src, readAt: prh.readAt }] : []),
    ...(f ? [f] : []),
  ];
  const w = {
    door: { id, name, town: t.name, municipality: t.municipality, website, offers: [], bookingMethod: "unknown", status: "unclaimed", facts, kind, ...nearCentre(id), placed: "near-centre", source: "keenable" } as TownDoor,
  };
  doors.set(id, w);
  index(w);
  prhAdded++;
}

// How a guest books, from the engine scan of the business's own site (scripts/engines/scan.ts --town <key>).
const enginesPath = `data/towns/${key}.engines.json`;
const engines: Record<string, { engine: string }> = existsSync(enginesPath) ? JSON.parse(readFileSync(enginesPath, "utf8")).doors : {};
const METHOD: Record<string, "phone" | "email" | "form"> = { phone: "phone", email: "email", form: "form" };
for (const w of doors.values()) {
  const e = engines[w.door.id];
  if (!e || e.engine === "unknown" || e.engine === "unreadable") continue;
  w.door.bookingMethod = METHOD[e.engine] ?? "online";
}

// Public bodies and the park service are not businesses a guest books.
for (const [id, w] of [...doors]) {
  if (/metsähallitus|metsahallitus|kaupunki|kunta\b|seurakunta/i.test(w.door.name) || /(^|\.)(metsa\.fi|nationalparks\.fi)$/.test(hostOf(w.door.website) ?? "")) {
    doors.delete(id);
    drop("a public body, not a business");
  } else if (NOT_FOR_TRAVELLERS.test(w.door.kind)) {
    doors.delete(id);
    drop(`not a traveller business (${w.door.kind})`);
  }
}

const all = [...doors.values()].map((w) => w.door).sort((a, b) => a.name.localeCompare(b.name, "fi"));
const kept = all.filter((d) => {
  if (d.facts.length === 0) {
    drop("no sourced fact");
    return false;
  }
  return true;
});
const file = TownSchema.parse({ town: t.name, centre: t.centre, builtAt: new Date().toISOString(), doors: kept });
const out = `data/towns/${key}.merged.json`;
writeFileSync(out, JSON.stringify(file, null, 1) + "\n");

const n = (f: (d: TownDoor) => unknown) => kept.filter(f).length;
const kinds: Record<string, number> = {};
for (const d of kept) kinds[d.kind] = (kinds[d.kind] ?? 0) + 1;
const report = {
  town: key,
  businesses: kept.length,
  byKind: Object.fromEntries(Object.entries(kinds).sort((a, b) => b[1] - a[1])),
  website: n((d) => d.website),
  phone: n((d) => d.phone),
  email: n((d) => d.email),
  bookingMethodKnown: n((d) => d.bookingMethod !== "unknown"),
  sourcedFact: n((d) => d.facts.length > 0),
  dropped,
  joined: { osmToSite: osmJoined, registerToDoor: prhJoined, registerOnly: prhAdded },
};
writeFileSync(`data/lapland/${key}.report.json`, JSON.stringify(report, null, 1) + "\n");
console.log(JSON.stringify(report, null, 1));
console.log(`wrote ${out}`);
