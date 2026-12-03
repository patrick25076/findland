// Profiles read with Keenable SELECT: the same facts the door builder keeps (offers with prices, hours, phone,
// email, how it takes bookings, logo, a source page for every fact), for many sites in two queries.
// Used when the door builder's own page answers are not available (3 December, from 15:05: every page came
// back "summary_failed"). Pages are picked the builder's way: home page plus the site's contact and price pages.
import { DoorSchema, type BookingMethod, type Door, type Offer } from "@/contracts/door";
import type { Fact } from "@/contracts/fact";
import { cleanUrls, search } from "@/keenable/client";
import { quote, selectRows, type Row } from "./select-rows";

export type Site = { host: string; website: string };
export type Read = { door?: Door; failed?: string };

const hostOf = (u: string) => new URL(u).hostname.toLowerCase().replace(/^www\./, "");
const EMPTY = new Set(["", "null", "unknown", "none", "n/a", "na", "not found", "not stated", "not available", "-"]);
const text = (v: string | null | undefined) => (v && !EMPTY.has(v.trim().toLowerCase()) ? v.trim() : undefined);
const LEGAL_PAGE = /(privacy|tietosuoja|terms|ehdot|cookie|evaste|gdpr|rekisteriseloste)/i;
const METHODS = ["online", "form", "email", "phone"];
const BOOKING_WORDS = /book|varaa|varau|reserv|tilaa|order|call|soita|puh|tel|email|sähköposti|@|form|lomake|contact|yhtey|buy|osta|shop|kauppa/i;

function factsSql(urls: string[]): string {
  return `SELECT url,
  f.business_name AS name,
  f.town AS town,
  f.phone AS phone,
  f.email AS email,
  f.opening_hours AS hours,
  f.booking_method AS booking_method,
  array_to_string(f.booking_method_evidence, ' | ') AS booking_evidence,
  regexp_extract(content, 'https?://[^\\s)"]+logo[^\\s)"]*\\.(?:png|svg|jpg|jpeg|webp)') AS logo
FROM (
  SELECT url, content,
    SEM_EXTRACT(
      content,
      'facts about the business that owns this website',
      business_name := 'the business''s own name as written on the page',
      town := 'town or city of the business address',
      phone := 'phone number of the business exactly as written',
      email := 'email address of the business exactly as written',
      opening_hours := 'opening hours or season, copied word for word',
      booking_method := 'how a customer books, reserves or orders, one word out of: online, form, email, phone. online means a booking calendar, web shop, table reservation or book now link to a booking system. form means a contact or enquiry form',
      evidence := 'per_field'
    ) AS f
  FROM WEB_FETCH(
    ${urls.map(quote).join(",\n    ")}
  )
)`;
}

function offersSql(set: string): string {
  return `SELECT url, UNNEST(
  SEM_EXTRACT_ALL(
    content,
    'a tour, activity, service, dish, room or product that the business owning this website sells',
    name := 'name of the offer copied word for word from the page',
    price := 'price exactly as written, with currency'
  ),
  recursive := true
)
FROM ${set}`;
}

/** Up to 5 pages per site: home, then the contact and price pages Keenable search finds on the site. */
async function pagesOf(site: Site): Promise<string[]> {
  const find = (q: string) => search(q, { site: site.host, maxResults: 2 }).catch(() => []);
  const [contact, prices] = await Promise.all([
    find("contact phone email address yhteystiedot puhelin"),
    find("prices services tours book menu hinnasto palvelut varaa"),
  ]);
  return cleanUrls([site.website, ...contact.map((r) => r.url), ...prices.map((r) => r.url)])
    .filter((u) => {
      try {
        return hostOf(u) === site.host;
      } catch {
        return false;
      }
    })
    .slice(0, 5);
}

function bestEvidence(joined: string | null): string | undefined {
  const parts = (joined ?? "").split(" | ").map((p) => p.trim()).filter(Boolean);
  return (parts.find((p) => BOOKING_WORDS.test(p)) ?? parts[0])?.slice(0, 300);
}

function assemble(site: Site, pages: string[], facts: Row[], offers: Row[]): Read {
  const rows = pages.map((u) => facts.find((r) => r.url && cleanUrls([r.url])[0] === u)).filter((r): r is Row => !!r);
  // A page WEB_FETCH redirected (to /en/ or /fi/) comes back under its new address: match by host as well.
  for (const r of facts) {
    try {
      if (r.url && hostOf(r.url) === site.host && !rows.includes(r)) rows.push(r);
    } catch {}
  }
  if (rows.length === 0) return { failed: `Keenable SELECT could not read ${site.host}` };
  const readAt = new Date().toISOString();
  const out: Fact[] = [];
  const add = (about: string, value: string, url: string) => out.push({ about, value, sourceUrl: url, readAt });
  const first = (key: string) => {
    for (const r of rows) {
      const v = text(r[key]);
      if (v) return { v, url: r.url! };
    }
    return undefined;
  };
  const name = first("name");
  if (name) add("name", name.v, name.url);
  const town = first("town");
  if (town) add("town", town.v, town.url);
  const hours = first("hours");
  if (hours) add("hours", hours.v, hours.url);
  const phone = first("phone");
  if (phone && phone.v.replace(/\D/g, "").length >= 6) add("phone", phone.v, phone.url);
  const email = first("email");
  if (email && /\S+@\S+\.\S+/.test(email.v)) add("email", email.v, email.url);

  const list: Offer[] = [];
  const seen = new Set<string>();
  const mine = offers.filter((o) => {
    try {
      return o.url && hostOf(o.url) === site.host && !LEGAL_PAGE.test(o.url);
    } catch {
      return false;
    }
  });
  // Priced offers first: a price is what an assistant can compare.
  for (const o of [...mine.filter((x) => text(x.price)), ...mine.filter((x) => !text(x.price))]) {
    const n = text(o.name);
    if (!n || n.length > 140 || seen.has(n.toLowerCase())) continue;
    seen.add(n.toLowerCase());
    const price = text(o.price);
    list.push(price ? { name: n, price } : { name: n });
    add("offer", price ? `${n}, ${price}` : n, o.url!);
    if (list.length >= 12) break;
  }

  // An online booking tool on any page beats a phone line on another.
  let bookingMethod: BookingMethod = "unknown";
  let from: Row | undefined;
  for (const r of rows) {
    const m = text(r.booking_method)?.toLowerCase();
    if (!m || !METHODS.includes(m) || !bestEvidence(r.booking_evidence)) continue;
    if (m === "online") {
      bookingMethod = "online";
      from = r;
      break;
    }
    if (bookingMethod === "unknown") {
      bookingMethod = m as BookingMethod;
      from = r;
    }
  }
  if (from) add("bookingMethod", `${bookingMethod}: ${bestEvidence(from.booking_evidence)}`, from.url!);

  const logo = rows.map((r) => text(r.logo)).find((l) => {
    try {
      return l && hostOf(l) === site.host && !/vastuullinen|green|partner|sponsor|tripadvisor|visit|award|sertifi|certif|payment|klarna|visa/i.test(l);
    } catch {
      return false;
    }
  });
  if (logo) add("logo", logo, rows[0].url!);

  const door = DoorSchema.safeParse({
    id: `door-${site.host.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`,
    name: name?.v ?? site.host,
    town: town?.v ?? "",
    website: site.website,
    offers: list,
    hours: hours?.v,
    phone: out.find((f) => f.about === "phone")?.value,
    email: out.find((f) => f.about === "email")?.value,
    bookingMethod,
    status: "unclaimed",
    facts: out.filter((f) => /^https?:\/\//.test(f.sourceUrl)),
  });
  return door.success ? { door: door.data } : { failed: "profile did not pass the door shape" };
}

/** Reads a batch of sites. Returns one result per host and the number of SELECT queries it took. */
export async function readProfiles(sites: Site[], label: string): Promise<{ byHost: Map<string, Read>; queries: number }> {
  const byHost = new Map<string, Read>();
  const pages = new Map<string, string[]>();
  for (let i = 0; i < sites.length; i += 4) {
    await Promise.all(sites.slice(i, i + 4).map(async (s) => pages.set(s.host, await pagesOf(s))));
  }
  const urls = cleanUrls([...pages.values()].flat());
  let queries = 0;
  try {
    const facts = await selectRows(factsSql(urls), `profiles ${label} facts (${urls.length} pages)`);
    queries += facts.queries;
    if (!facts.sourceSet) throw new Error("SELECT did not name the fetched set");
    const offers = await selectRows(offersSql(facts.sourceSet), `profiles ${label} offers`);
    queries += offers.queries;
    for (const s of sites) byHost.set(s.host, assemble(s, pages.get(s.host) ?? [], facts.rows, offers.rows));
  } catch (e) {
    for (const s of sites) byHost.set(s.host, { failed: `SELECT: ${(e as Error).message.slice(0, 150)}` });
  }
  return { byHost, queries };
}
