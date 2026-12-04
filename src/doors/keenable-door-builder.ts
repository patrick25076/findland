import type { Page } from "keenable";
import { DoorSchema, type BookingMethod, type Door, type Offer } from "@/contracts/door";
import type { DoorBuilder } from "@/contracts/door-builder";
import type { Fact } from "@/contracts/fact";
import { cleanUrls, fetchWithSchema, search } from "@/keenable/client";
import { withRegistered } from "@/register/registered-fact";

const NOT_OWN_SITE = [
  "cards.keenable.ai", "findland.app", "findland-app.vercel.app",
  "tripadvisor", "getyourguide", "viator", "visitrovaniemi", "visitfinland", "booking.com", "expedia",
  "klook", "trivago", "airbnb", "hotels.com", "agoda", "kayak", "lonelyplanet", "civitatis", "musement",
  "tiqets", "headout", "bokun", "fareharbor.com", "facebook.com", "instagram.com", "youtube.com",
  "tiktok.com", "linkedin.com", "x.com", "twitter.com", "wikipedia.org", "reddit.com", "google.",
  "yelp.", "fonecta", "finder.fi", "urakkamaailma", "asiakastieto", "kauppalehti", "yrityshaku",
  "092.fi", "eniro", "palvelukartta", "oikotie", "tori.fi", "duunitori",
];

const LEGAL_PAGE = /(privacy|tietosuoja|terms|ehdot|cookie|evaste|gdpr|rekisteriseloste)/i;

const NO_FACTS_PAGE = /(privacy|tietosuoja|cookie|evaste|gdpr|rekisteriseloste|\/apply|careers|rekry)/i;
const MAX_PAGES = 5;
const ENOUGH = 3;
const GRACE_MS = 400;

const BOOKING_METHODS = ["phone", "email", "form", "online", "unknown"] as const;

const SCHEMA = {
  type: "object",
  properties: {
    business_name: { type: "string", description: "The business's own name as written on the page" },
    town: { type: "string", description: "Town or city of the business address. Empty if not on the page" },
    offers: {
      type: "array",
      description:
        "Services, tours or products the business sells, as listed on this page. Copy each name word for word " +
        "from the page. Not legal or privacy text. Empty if none",
      items: {
        type: "object",
        properties: {
          name: { type: "string", description: "Name copied word for word from the page" },
          price: { type: "string", description: "Price exactly as written, with currency. Empty if not stated" },
        },
        required: ["name", "price"],
      },
    },
    opening_hours: { type: "string", description: "Opening hours or season, copied word for word. Empty if not on the page" },
    service_area: { type: "string", description: "Area or towns served, copied word for word. Empty if not on the page" },
    phone: { type: "string", description: "Phone number exactly as written. Empty if not on the page" },
    email: { type: "string", description: "Email address exactly as written. Empty if not on the page" },
    booking_method: {
      type: "string",
      enum: [...BOOKING_METHODS],
      description:
        "How a customer books: phone, email, form (a contact or request-a-quote form), online (a booking " +
        "calendar or booking system with instant booking), unknown if the page does not say",
    },
    booking_evidence: {
      type: "string",
      description: "The sentence on the page that says how to book, copied word for word. Empty if none",
    },
    payment_terms: {
      type: "string",
      description:
        "The sentence on the page about how or when the customer pays (deposit, pay on site, card or cash, invoice), " +
        "copied word for word. Empty if the page has none",
    },
    cancellation_terms: {
      type: "string",
      description: "The sentence on the page about cancelling a booking, copied word for word. Empty if the page has none",
    },
  },
  required: [
    "business_name", "town", "offers", "opening_hours", "service_area", "phone", "email",
    "booking_method", "booking_evidence", "payment_terms", "cancellation_terms",
  ],
};

const EMPTY = new Set(["", "null", "unknown", "none", "n/a", "na", "not found", "not stated", "not available", "-"]);

function text(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  const t = v.trim();
  return EMPTY.has(t.toLowerCase()) ? undefined : t;
}

function hostOf(url: string): string {
  return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
}

function isOwnSite(url: string): boolean {
  try {
    const host = hostOf(url);
    return !NOT_OWN_SITE.some((bad) => host.includes(bad));
  } catch {
    return false;
  }
}

function digits(s: string): string {
  return s.replace(/\D/g, "");
}

/** A value the model returns must be on the page it cites, or it was guessed. */
function onPage(page: Page, about: "phone" | "email", value: string): boolean {
  if (!page.content || page.truncated) return about === "email" ? /\S+@\S+\.\S+/.test(value) : digits(value).length >= 6;
  if (about === "email") return page.content.toLowerCase().includes(value.toLowerCase());
  const want = digits(value).slice(-7);
  return want.length >= 6 && digits(page.content).includes(want);
}

export function doorId(website: string): string {
  const slug = hostOf(website).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  // sec1: ids that start with door-demo are the team's own demo businesses, which may be called on stage. A real
  // site whose address starts with "demo" must never get such an id.
  return slug.startsWith("demo") ? `door-site-${slug}` : `door-${slug}`;
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function usable(pages: Page[]): Page[] {
  return pages.filter((p) => !p.error && !p.answerError && p.structured);
}

export class KeenableDoorBuilder implements DoorBuilder {
  async build(nameOrSearch: string): Promise<Door> {
    const started = performance.now();
    const results = await search(nameOrSearch, { maxResults: 10 });
    const home = results.find((r) => isOwnSite(r.url));
    if (!home) throw new Error(`No own website found for "${nameOrSearch}"`);
    const door = await this.buildFromSite(home.url);
    console.log(`[door] ${door.id} built in ${Math.round(performance.now() - started)}ms`);
    return door;
  }

  async find(searchText: string, max = 3): Promise<Door[]> {
    const results = await search(searchText, { maxResults: 15 });
    const sites: string[] = [];
    const hosts = new Set<string>();
    for (const r of results) {
      if (!isOwnSite(r.url)) continue;
      const h = hostOf(r.url);
      if (hosts.has(h)) continue;
      hosts.add(h);
      sites.push(r.url);
      if (sites.length >= max) break;
    }
    // Side by side. The one gate in src/keenable/limit.ts keeps the whole process under KEENABLE_RPS.
    // The slowest site used to set the time for all. Now the answer goes out once ENOUGH businesses are
    // built, plus a short wait for any that are nearly done. Search order is kept.
    const built: (Door | null | undefined)[] = sites.map(() => undefined);
    const inOrder = () => built.filter((d): d is Door => Boolean(d));
    return new Promise<Door[]>((resolve) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      if (sites.length === 0) resolve([]);
      sites.forEach(async (site, i) => {
        try {
          built[i] = await this.buildFromSite(site);
        } catch (err) {
          built[i] = null;
          console.log(`[door] skipped ${site}: ${(err as Error).message}`);
        }
        if (built.every((d) => d !== undefined)) {
          clearTimeout(timer);
          resolve(inOrder());
        } else if (inOrder().length >= ENOUGH && !timer) {
          timer = setTimeout(() => resolve(inOrder()), GRACE_MS);
        }
      });
    });
  }

  async buildFromSite(foundUrl: string): Promise<Door> {
    const origin = new URL(foundUrl).origin;
    const domain = hostOf(foundUrl);
    // One search inside the site, not two: five sites at once used to send 11 requests in the first second
    // and hit the limit every time, which cost a full second of waiting.
    const inside = await search("prices tours services book contact phone hinnasto palvelut varaa yhteystiedot", {
      site: domain,
      maxResults: 6,
    });
    // Order sets which page wins a field: found page, home, then the pages the site search found.
    // Keenable's model reads each page against the schema and the slowest page sets the time. Five pages that
    // can hold facts beat eight with privacy and cookie pages among them (measured in tasks/kn1.md).
    const urls = cleanUrls([foundUrl, origin, ...inside.map((r) => r.url)])
      .filter((u) => hostOf(u) === domain && !NO_FACTS_PAGE.test(u))
      .slice(0, MAX_PAGES);

    let pages = usable(await fetchWithSchema(urls, SCHEMA));
    if (pages.length === 0) {
      await sleep(500);
      pages = usable(await fetchWithSchema(urls, SCHEMA));
    }
    if (pages.length === 0) throw new Error(`Keenable could not read ${domain}`);
    return withRegistered(this.merge(origin, pages), pages.map((p) => p.content ?? ""));
  }

  /** A business whose whole site is one page: that page alone, read live. No search, no other page of the host. */
  async buildFromPage(url: string): Promise<Door> {
    let pages = usable(await fetchWithSchema([url], SCHEMA, { live: true }));
    for (let again = 0; pages.length === 0 && again < 2; again++) {
      await sleep(700);
      pages = usable(await fetchWithSchema([url], SCHEMA, { live: true }));
    }
    if (pages.length === 0) throw new Error(`Keenable could not read ${url}`);
    return this.merge(url, pages);
  }

  private merge(website: string, pages: Page[]): Door {
    const readAt = new Date().toISOString();
    const facts: Fact[] = [];
    const add = (about: string, value: string, page: Page) =>
      facts.push({ about, value, sourceUrl: page.url, readAt });

    const first = (key: string, check?: (page: Page, v: string) => boolean) => {
      for (const page of pages) {
        const v = text(page.structured?.[key]);
        if (v && (!check || check(page, v))) return { v, page };
      }
      return undefined;
    };

    const name = first("business_name");
    if (name) add("name", name.v, name.page);
    const town = first("town");
    if (town) add("town", town.v, town.page);
    const hours = first("opening_hours");
    if (hours) add("hours", hours.v, hours.page);
    const area = first("service_area");
    if (area) add("area", area.v, area.page);
    const phone = first("phone", (p, v) => onPage(p, "phone", v));
    if (phone) add("phone", phone.v, phone.page);
    const email = first("email", (p, v) => onPage(p, "email", v));
    if (email) add("email", email.v, email.page);

    const offers: Offer[] = [];
    const offerNames = new Set<string>();
    for (const page of pages) {
      if (LEGAL_PAGE.test(page.url)) continue;
      const list = page.structured?.offers;
      if (!Array.isArray(list)) continue;
      for (const o of list as Record<string, unknown>[]) {
        const offerName = text(o?.name);
        if (!offerName || offerNames.has(offerName.toLowerCase())) continue;
        offerNames.add(offerName.toLowerCase());
        const price = text(o?.price);
        offers.push(price ? { name: offerName, price } : { name: offerName });
        add("offer", price ? `${offerName}, ${price}` : offerName, page);
        if (offers.length >= 12) break;
      }
      if (offers.length >= 12) break;
    }

    // An online booking tool on any page beats a phone line on another: only say "not bookable online" when none was seen.
    let bookingMethod: BookingMethod = "unknown";
    let bookingPage: Page | undefined;
    for (const page of pages) {
      const m = page.structured?.booking_method;
      if (typeof m !== "string" || !BOOKING_METHODS.includes(m as BookingMethod) || m === "unknown") continue;
      if (m === "online") {
        bookingMethod = "online";
        bookingPage = page;
        break;
      }
      if (bookingMethod === "unknown") {
        bookingMethod = m as BookingMethod;
        bookingPage = page;
      }
    }
    if (bookingPage) {
      const evidence = text(bookingPage.structured?.booking_evidence);
      add("bookingMethod", evidence ? `${bookingMethod}: ${evidence}` : bookingMethod, bookingPage);
    }

    // What the business's own pages say about paying and cancelling, kept word for word with the page.
    const payment = first("payment_terms");
    if (payment) add("payment", payment.v, payment.page);
    const cancellation = first("cancellation_terms");
    if (cancellation) add("cancellation", cancellation.v, cancellation.page);

    const look = pages.find((p) => p.favicon || p.image);
    if (look?.favicon) add("logo", look.favicon, look);
    if (look?.image) add("image", look.image, look);

    return DoorSchema.parse({
      id: doorId(website),
      name: name?.v ?? pages[0].title ?? hostOf(website),
      town: town?.v ?? "",
      website,
      offers,
      hours: hours?.v,
      phone: phone?.v,
      email: email?.v,
      bookingMethod,
      status: "unclaimed",
      facts: facts.filter((f) => /^https?:\/\//.test(f.sourceUrl)),
    });
  }
}
