// Turn the saved OpenStreetMap file of a town into information-only doors and merge them with the
// Keenable-built town file. Reads data/osm/<town>-osm-*.json (never a live Overpass call) and
// data/towns/<town>.json, writes data/towns/<town>.merged.json.
// Run: pnpm town:osm rovaniemi
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import type { Fact } from "@/contracts/fact";
import { laplandTown } from "@/lapland/towns";
import { TownSchema, type TownDoor } from "@/town/town";

type Element = {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags: Record<string, string>;
};

const slug = (process.argv[2] ?? "").toLowerCase();
if (!/^[a-z0-9-]{1,40}$/.test(slug)) {
  console.error("Usage: pnpm town:osm <town>");
  process.exit(1);
}

const LAP_TOWN = Boolean(laplandTown(slug));
const NAME_MATCH_METRES = 150;
const SAME_PLACE_METRES = 1000;

// Things that are not a business: boards, views, art, huts, museums, public washing places.
const NOT_A_BUSINESS: Record<string, RegExp> = {
  tourism: /^(information|viewpoint|artwork|wilderness_hut|museum|picnic_site|yes)$/,
  amenity: /^(carpet_washing|shelter|ranger_station|fuel)$/,
  leisure: /^(bird_hide|firepit)$/,
  shop: /^(mall|supermarket|convenience|kiosk|department_store|alcohol)$/,
  office: /^(company)$/,
};
// Kept only with a website or a phone: without one they are mostly city fields, tracks and sights.
const NEEDS_CONTACT: Record<string, RegExp> = {
  tourism: /^(attraction|camp_site|caravan_site)$/,
  leisure: /^(sports_centre|fishing)$/,
};

const CHAINS = new RegExp(
  "^(" +
    [
      "hesburger", "k[-‑ ]?(super)?market", "k[-‑ ]?citymarket", "k[-‑ ]?rauta", "s[- ]?market", "sale", "prisma", "lidl",
      "r[- ]?kioski", "ärrä", "alko", "kotipizza", "subway", "mcdonald'?s", "burger king", "scan burger", "tokmanni",
      "scandic", "sokos", "rosso", "amarillo", "(bar )?fransmanni", "coffee house", "espresso house", "robert'?s coffee",
      "pancho villa", "amica", "europcar", "hertz", "finn-rent", "st1", "neste", "helmisimpukka", "motonet", "puuilo",
      "jysk", "rusta", "gigantti", "power", "euronics", "intersport", "stadium", "partioaitta", "marimekko", "iittala",
      "h&m", "kappahl", "cubus", "vero moda", "dressmann", "carlings", "clas ohlson", "normal", "telia", "specsavers",
      "instrumentarium", "nissen", "suomalainen kirjakauppa", "asko", "isku", "sotka", "vepsäläinen", "karkiainen",
      "minimani", "hankkija", "ikh", "mekonomen", "etra", "kontti", "luhta", "rituals", "skuba", "fressi", "ladyline",
      "forenom", "toyota", "kone", "autoklinikka", "touring cars", "sol", "lapland hotels", "ekocenter",
    ].join("|") +
    ")( |$)",
  "i",
);
const PUBLIC_OPERATOR = /metsähallitus|kaupunki|city of|parks & wildlife|kyläyhdistys|kotiseutuyhdistys|puolustusvoimat|leijona|seurakunta/i;
const PUBLIC_NAME =
  /uimahalli|pallokenttä|railway station|tourist information|asiointipiste|varuskunta|sotilaskoti|leirikeskus|monitoimitalo|lintutorni|näkötorni|autiotupa|päivätupa|laavu|luontopolku|retkeilyalue|yhdistyksen|(^| )(koulu|kirjasto|posti|op|bank)( |$)|peruskoulu|lukio|yliopisto|päiväkoti|pankki|nordea/i;

// Hosts many businesses share: a match on these says nothing.
const SHARED_HOSTS =
  /(^|\.)(facebook\.com|instagram\.com|santaclausvillage\.info|visitrovaniemi\.fi|booking\.com|airbnb\.[a-z.]+|tripadvisor\.[a-z.]+|google\.com|rovaniemi\.fi|nettivaraus\.fi|johku\.com|bokun\.io|linktr\.ee|wixsite\.com)$/;

const KIND_OF: Record<string, string> = {
  "amenity=restaurant": "restaurant",
  "amenity=cafe": "cafe",
  "amenity=fast_food": "fast food",
  "amenity=pub": "pub",
  "amenity=bar": "bar",
  "amenity=car_rental": "car rental",
  "amenity=ski_rental": "ski rental",
  "amenity=dentist": "dentist",
  "leisure=sauna": "sauna",
  "leisure=sports_centre": "sports centre",
  "leisure=fitness_centre": "gym",
  "leisure=horse_riding": "horse riding",
  "leisure=resort": "resort",
  "tourism=chalet": "guesthouse",
  "tourism=guest_house": "guesthouse",
  "tourism=apartment": "guesthouse",
  "tourism=hotel": "hotel",
  "tourism=hostel": "hostel",
  "tourism=motel": "hotel",
  "tourism=resort": "resort",
  "tourism=camp_site": "campsite",
  "tourism=caravan_site": "campsite",
  "tourism=theme_park": "theme park",
  "tourism=attraction": "attraction",
  "shop=gift": "souvenir shop",
  "shop=hairdresser": "hairdresser",
  "shop=car_repair": "car repair",
  "shop=travel_agency": "tour office",
  "office=guide": "tour guide",
  "office=travel_agent": "tour office",
  "craft=plumber": "plumber",
  "shop=rental": "rental",
  "shop=photo": "photographer",
};

function kindOf(tags: Record<string, string>): string {
  for (const key of ["office", "craft", "amenity", "leisure", "tourism", "shop"]) {
    const v = tags[key];
    if (!v) continue;
    const known = KIND_OF[`${key}=${v}`];
    if (known) return known;
    const word = v.split(";")[0].replace(/^shop=/, "").replace(/_/g, " ");
    return key === "shop" && word !== "yes" ? `${word} shop` : word === "yes" ? "shop" : word;
  }
  return "business";
}

function isBusiness(e: Element): boolean {
  const t = e.tags;
  for (const [key, re] of Object.entries(NOT_A_BUSINESS)) if (t[key] && re.test(t[key])) return false;
  if (t["brand:wikidata"] || t["brand:wikipedia"] || t["operator:wikidata"]) return false;
  if (CHAINS.test(t.name.trim()) || (t.brand && CHAINS.test(t.brand))) return false;
  if (PUBLIC_NAME.test(t.name)) return false;
  if (t.operator && PUBLIC_OPERATOR.test(t.operator)) return false;
  if (/^(public|government)$/.test(t["operator:type"] ?? "")) return false;
  if (t.tourism === "attraction" && t.historic) return false;
  // An animal farm or a company drawn as a sight is a business even with no contact on the map.
  // Lapland towns: a single private cabin is left out unless a business with a website rents it.
  if (LAP_TOWN && /^(chalet|apartment|guest_house|holiday_house|cabin)$/.test(t.tourism ?? "") && !websiteOf(t)) return false;
  const contact = Boolean(websiteOf(t) || phoneOf(t) || t.attraction === "animal" || /\b(oy|kennel|husky|safari)/i.test(t.name));
  for (const [key, re] of Object.entries(NEEDS_CONTACT)) if (t[key] && re.test(t[key]) && !contact) return false;
  return true;
}

function websiteOf(t: Record<string, string>): string | undefined {
  const raw = (t.website ?? t["contact:website"] ?? t.url ?? "").split(";")[0].trim();
  if (!raw) return undefined;
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const u = new URL(withScheme);
    return u.hostname.includes(".") ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}
const phoneOf = (t: Record<string, string>) => (t.phone ?? t["contact:phone"] ?? "").split(";")[0].trim() || undefined;
const emailOf = (t: Record<string, string>) => (t.email ?? t["contact:email"] ?? "").split(";")[0].trim() || undefined;

function hostOf(url: string | undefined): string | undefined {
  if (!url) return undefined;
  try {
    const h = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
    return SHARED_HOSTS.test(h) ? undefined : h;
  } catch {
    return undefined;
  }
}

function baseName(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[’'´`]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function normName(name: string): string {
  return baseName(name)
    .replace(/\b(oy|ab|ky|tmi|ltd|rovaniemi|ravintola|restaurant|the)\b/g, " ")
    .replace(/\s+/g, "")
    .trim();
}

// "Santa Claus Holiday Village Reception" is the same business as "Santa Claus Holiday Village".
function sameName(a: string, b: string): boolean {
  if (normName(a) && normName(a) === normName(b)) return true;
  const [x, y] = [baseName(a), baseName(b)].sort((p, q) => p.length - q.length);
  return x.length >= 6 && y.startsWith(`${x} `);
}

function metres(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.sqrt(x * x + y * y) * 6371000;
}

const osmFile = readdirSync("data/osm")
  .filter((f) => f.startsWith(`${slug}-osm-`) && f.endsWith(".json"))
  .sort()
  .pop();
if (!osmFile) {
  console.error(`No saved OpenStreetMap file data/osm/${slug}-osm-*.json`);
  process.exit(1);
}
const osm = JSON.parse(readFileSync(`data/osm/${osmFile}`, "utf8")) as {
  osm3s?: { timestamp_osm_base?: string };
  elements: Element[];
};
const readAt = new Date(osm.osm3s?.timestamp_osm_base ?? Date.now()).toISOString();
// A Lapland town has no Keenable-built file: it starts from an empty town at the registry's centre.
const lap = laplandTown(slug);
const town = existsSync(`data/towns/${slug}.json`)
  ? TownSchema.parse(JSON.parse(readFileSync(`data/towns/${slug}.json`, "utf8")))
  : TownSchema.parse({ town: lap?.name ?? slug, centre: lap?.centre ?? { lat: 0, lng: 0 }, builtAt: new Date().toISOString(), doors: [] });

const dropped = { notBusiness: 0, noPosition: 0, sameAsAnother: 0 };
const osmDoors: TownDoor[] = [];
for (const e of osm.elements) {
  if (!e.tags?.name) continue;
  if (!isBusiness(e)) {
    dropped.notBusiness++;
    continue;
  }
  const lat = e.lat ?? e.center?.lat;
  const lng = e.lon ?? e.center?.lon;
  if (typeof lat !== "number" || typeof lng !== "number") {
    dropped.noPosition++;
    continue;
  }
  const sourceUrl = `https://www.openstreetmap.org/${e.type}/${e.id}`;
  const t = e.tags;
  const name = t.name.trim();
  const kind = kindOf(t);
  const website = websiteOf(t);
  const phone = phoneOf(t);
  const email = emailOf(t);
  const hours = t.opening_hours?.trim() || undefined;
  const fact = (about: string, value: string | undefined): Fact[] => (value ? [{ about, value, sourceUrl, readAt }] : []);
  osmDoors.push({
    id: `door-osm-${e.type}-${e.id}`,
    name,
    town: town.town,
    website,
    offers: [],
    hours,
    phone,
    email,
    bookingMethod: "unknown",
    status: "unclaimed",
    facts: [
      ...fact("name", name),
      ...fact("kind", kind),
      ...fact("lat", String(lat)),
      ...fact("lng", String(lng)),
      ...fact("website", website),
      ...fact("phone", phone),
      ...fact("email", email),
      ...fact("hours", hours),
    ],
    kind,
    ...(lap ? { municipality: lap.municipality } : {}),
    lat,
    lng,
    placed: "osm",
    source: "osm",
  });
}

// One business drawn as many cabins or buildings: keep the entry with the most facts.
const unique: TownDoor[] = [];
for (const d of [...osmDoors].sort((a, b) => b.facts.length - a.facts.length)) {
  const twin = unique.find(
    (u) =>
      sameName(u.name, d.name) &&
      (metres(u, d) <= SAME_PLACE_METRES || (hostOf(u.website) && hostOf(u.website) === hostOf(d.website))),
  );
  if (!twin) unique.push(d);
  else {
    dropped.sameAsAnother++;
    // Same number of facts: the shorter name is the business, the longer one its reception or annex.
    if (d.name.length < twin.name.length && d.facts.length === twin.facts.length) unique[unique.indexOf(twin)] = d;
  }
}

const taken = new Set<string>();
const merges: string[] = [];
let byHost = 0;
let byName = 0;
const keenable: TownDoor[] = town.doors.map((k) => {
  const host = hostOf(k.website);
  const kName = normName(k.name);
  const free = unique.filter((o) => !taken.has(o.id));
  const sameHost = host ? free.filter((o) => hostOf(o.website) === host) : [];
  const words = (n: string) => n.toLowerCase().split(/[^a-zåäö0-9]+/).filter((w) => w.length > 2);
  const overlap = (o: TownDoor) => words(o.name).filter((w) => words(k.name).includes(w)).length;
  let match: TownDoor | undefined = sameHost.sort((a, b) => overlap(b) - overlap(a) || b.facts.length - a.facts.length)[0];
  let how = "website host";
  if (!match && kName) {
    // A Keenable door placed near the centre has no real position, so its distance says nothing.
    match = free
      .filter((o) => normName(o.name) === kName && (k.placed === "near-centre" || metres(o, k) <= NAME_MATCH_METRES))
      .sort((a, b) => metres(a, k) - metres(b, k))[0];
    how = k.placed === "near-centre" ? "name (Keenable door had no real position)" : `name within ${NAME_MATCH_METRES} m`;
  }
  if (!match) return { ...k, source: "keenable" as const };
  taken.add(match.id);
  if (how === "website host") byHost++;
  else byName++;
  const from = match.facts[0].sourceUrl;
  merges.push(`${k.name}  <=  ${match.name}  [${how}]  ${from}`);
  const extra = match.facts.filter(
    (f) =>
      f.about === "lat" ||
      f.about === "lng" ||
      ((f.about === "phone" || f.about === "hours" || f.about === "website") && !k[f.about]),
  );
  return {
    ...k,
    website: k.website ?? match.website,
    phone: k.phone ?? match.phone,
    hours: k.hours ?? match.hours,
    lat: match.lat,
    lng: match.lng,
    placed: "osm" as const,
    source: "keenable+osm" as const,
    facts: [...k.facts, ...extra],
  };
});

const osmOnly = unique.filter((o) => !taken.has(o.id)).sort((a, b) => a.name.localeCompare(b.name, "fi"));
const merged = TownSchema.parse({ ...town, builtAt: new Date().toISOString(), doors: [...keenable, ...osmOnly] });
const out = lap ? `data/lapland/${slug}.osm.json` : `data/towns/${slug}.merged.json`;
writeFileSync(out, JSON.stringify(merged, null, 1) + "\n");

const has = (f: (d: TownDoor) => unknown) => osmOnly.filter(f).length;
console.log(merges.join("\n"));
console.log(`\nOpenStreetMap file: data/osm/${osmFile}, ${osm.elements.length} named places, read at ${readAt}`);
console.log(`left out: ${dropped.notBusiness} chains, public offices and things that are not a business; ${dropped.sameAsAnother} repeats of the same business; ${dropped.noPosition} with no position`);
console.log(`business-like places from OpenStreetMap: ${unique.length}`);
console.log(`Keenable doors: ${town.doors.length}, of which ${taken.size} matched an OpenStreetMap place (${byHost} by website host, ${byName} by name) and got its exact position`);
console.log(`merged town: ${merged.doors.length} doors = ${town.doors.length - taken.size} Keenable only + ${taken.size} Keenable with OpenStreetMap position + ${osmOnly.length} OpenStreetMap only`);
console.log(`OpenStreetMap only: ${has((d) => d.website)} with a website, ${has((d) => d.phone)} with a phone, ${has((d) => d.hours)} with opening hours`);
console.log(`wrote ${out}`);
