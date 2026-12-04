import type { ActRecipe } from "../../browser/boat/act-remote";
import type { Door } from "@/contracts/door";
import { HUSKY_DOOR_ID, HUSKY_URL, huskyDoorFixed } from "@/demo-husky/farm";

// One recipe per site: the steps with their selectors and a check after each. A recipe is written by hand
// after read only visits. A model is asked only when a page differs from it (src/act/which.ts).

export type Target = {
  /** Which recipe this is, for the "last good run" kept for the stage. */
  key: string;
  operator: string;
  tour: string;
  url: string;
  /** The sites the tab may open during the run. */
  hosts: string[];
  recipe: ActRecipe;
  /** The price of one person when our own data holds it, to show our sum next to what the page says. */
  pricePerPerson?: number;
  /** Guest details this form cannot do without. book_for_me asks for them before a browser starts. */
  needs?: ("email" | "phone" | "hotel")[];
  /** The run works in the owner's signed in browser (his session machine) instead of a fresh one. */
  session?: boolean;
  /** The owner's own card, saved on the session machine, may be typed by the helper on this site. */
  card?: boolean;
  /** More values the recipe types, made from the wish (a date in the form's own format). Never a guest detail. */
  extra?: Record<string, string>;
  /** The form has no field for a time: the business answers with one. */
  noTime?: boolean;
};

export type Wish = { offer?: string; date: string; time?: string; people: number };

const priceOf = (text?: string) => {
  const m = text?.match(/€\s?(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s?€/);
  return m ? Number((m[1] ?? m[2]).replace(",", ".")) : undefined;
};

function pickOffer(door: Door, wanted?: string) {
  if (!wanted) return door.offers[0];
  const words = wanted.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2);
  let best = door.offers[0];
  let bestScore = 0;
  for (const o of door.offers) {
    const name = o.name.toLowerCase();
    const score = words.filter((w) => name.includes(w)).length;
    if (score > bestScore) [best, bestScore] = [o, score];
  }
  return best;
}

/** Our own demo farm: one page with a request form, no payment. The whole flow is proven here first. */
function huskyFarm(door: Door, wish: Wish): Target {
  const offer = pickOffer(door, wish.offer);
  const form = 'form[action$="/received"]';
  return {
    key: "demo-husky-farm",
    operator: door.name,
    tour: offer?.name ?? "Husky safari",
    url: HUSKY_URL,
    hosts: ["findland.app"],
    pricePerPerson: priceOf(offer?.price),
    recipe: {
      steps: [
        { do: "goto", url: HUSKY_URL, say: "Opened the booking page of {operator}", check: { selector: form } },
        { do: "type", selector: `${form} input[name="service"]`, value: "{tour}", say: "Chose the tour: {tour}" },
        { do: "fill", selector: `${form} input[name="visitDate"]`, value: "{date}", say: "Picked {dateWords}" },
        { do: "fill", selector: `${form} input[name="visitTime"]`, value: "{time}", say: "Picked {time}" },
        { do: "fill", selector: `${form} input[name="people"]`, value: "{people}", say: "Set {peopleWords}" },
        { do: "type", selector: `${form} input[name="fullName"]`, value: "{guest_name}", say: "Typed the name" },
        { do: "type", selector: `${form} input[name="contact"]`, value: "{guest_contact}", say: "Typed the phone or email", optional: true },
        { do: "type", selector: `${form} textarea[name="details"]`, value: "{guest_message}", say: "Typed the message. It says an AI assistant sent this for the guest" },
      ],
      read: {
        operator: "main h1",
        prices: "main table",
        payNow: 'section:has(h2:has-text("Payment and cancellation")) p',
        terms: ['section:has(h2:has-text("Payment and cancellation"))'],
      },
      final: { selector: `${form} button[type="submit"]`, text: "Send booking request" },
      after: { check: { selector: '[data-received="latest"]' }, text: "main" },
    },
  };
}


/** Huskypoint's own booking request form: one page, no payment. Their staff confirm by email. Read on 4 December. */
function huskypoint(wish: Wish): Target {
  const PROGRAMMES = [
    { name: "Husky Favorite + transportations 195€/person, 135€/child 3-12yrs", price: 195, words: ["favorite", "favourite"], transport: true },
    { name: "Husky Favorite no transportations 165€/person, 115€/child 3-12yrs", price: 165, words: ["favorite", "favourite"], transport: false },
    { name: "Deeper Forest + transportations 240€/person, 165€/child 3-12y", price: 240, words: ["deeper", "forest"], transport: true },
    { name: "Deeper Forest no transportations 210€/person, 145€/child 3-12yrs", price: 210, words: ["deeper", "forest"], transport: false },
  ];
  const asked = (wish.offer ?? "").toLowerCase();
  const noTransport = /no transport|without transport|own car/.test(asked);
  const pick = PROGRAMMES.find((p) => p.words.some((w) => asked.includes(w)) && p.transport === !noTransport) ?? PROGRAMMES[noTransport ? 1 : 0];
  const [y, m, d] = wish.date.split("-");
  const url = "https://huskypoint.fi/en/booking/";
  const form = "form#gform_1";
  return {
    key: "huskypoint",
    operator: "Huskypoint",
    tour: pick.name,
    url,
    hosts: ["huskypoint.fi"],
    pricePerPerson: pick.price,
    needs: ["email", "phone", "hotel"],
    extra: { dateTyped: `${d}/${m}/${y}` },
    noTime: true,
    recipe: {
      steps: [
        { do: "goto", url, say: "Opened the booking page of {operator}", check: { selector: form } },
        { do: "click", selector: "button.cmplz-deny", say: "Said no to the cookies", optional: true },
        { do: "select", selector: `${form} #input_1_1`, value: "{tour}", say: "Chose the programme: {tour}" },
        { do: "type", selector: `${form} #input_1_2`, value: "{dateTyped}", say: "Picked {dateWords}" },
        { do: "select", selector: `${form} #input_1_14`, value: "{people}", say: "Set {peopleWords}" },
        { do: "type", selector: `${form} #input_1_5_3`, value: "{guest_first}", say: "Typed the first name" },
        { do: "type", selector: `${form} #input_1_5_6`, value: "{guest_last}", say: "Typed the last name" },
        { do: "type", selector: `${form} #input_1_6`, value: "{guest_email}", say: "Typed the email" },
        { do: "type", selector: `${form} #input_1_7`, value: "{guest_phone}", say: "Typed the phone" },
        { do: "type", selector: `${form} #input_1_11`, value: "{guest_hotel}", say: "Typed the hotel" },
        { do: "type", selector: `${form} #input_1_13_3`, value: "{guest_first}", say: "Typed the first name of the room booking" },
        { do: "type", selector: `${form} #input_1_13_6`, value: "{guest_last}", say: "Typed the last name of the room booking" },
        { do: "type", selector: `${form} #input_1_19`, value: "{guest_message}", say: "Typed the message. It says an AI assistant sent this for the guest" },
      ],
      read: {
        prices: `${form} #input_1_1 option:checked`,
        payNow: "div.o-primary__content > p",
        terms: ["div.o-primary__content > p"],
      },
      final: { selector: "button#gform_submit_button_1", text: "Submit" },
      after: { check: { selector: "#gform_confirmation_message_1, .gform_confirmation_message" }, text: "#gform_confirmation_message_1, .gform_confirmation_message" },
    },
  };
}

export const GYG_DOOR_ID = "gyg-arktikum-ticket";
export const GYG_HUSKY_ID = "gyg-husky-sleigh";
const GYG_ARKTIKUM = { path: "rovaniemi-l2653/rovaniemi-arktikum-science-centre-and-museum-entry-ticket-t833435/", operator: "Arktikum (on GetYourGuide)", tour: "Arktikum Science Centre and Museum entry ticket", price: 22 };
const GYG_HUSKY = { path: "rovaniemi-l2653/from-rovaniemi-5km-passenger-husky-sleigh-ride-t434393/", operator: "Wonderlapland (on GetYourGuide)", tour: "From Rovaniemi: 2-5km passenger Husky Sleigh Ride", price: 170 };
const GYG_TOURS = { [GYG_DOOR_ID]: GYG_ARKTIKUM, [GYG_HUSKY_ID]: GYG_HUSKY } as const;
const gygUrl = (id: string) => `https://www.getyourguide.com/${GYG_TOURS[id as keyof typeof GYG_TOURS].path}`;

/** A tour sold on GetYourGuide, shown to book_for_me as a business. Fixed in code, like the demo farm. */
export function gygDoorFixed(id: string = GYG_DOOR_ID): Door {
  const t = GYG_TOURS[id as keyof typeof GYG_TOURS] ?? GYG_ARKTIKUM;
  return { ...huskyDoorFixed(), id, name: `${t.tour} (on GetYourGuide)`, website: gygUrl(id), offers: [{ name: t.tour, price: `€${t.price}` }], facts: [], howToPay: { kind: "on_arrival", note: "Reserve now and pay later on GetYourGuide: nothing is charged today" } } as Door;
}

/** Which tour a business argument means, or null. The words of the call are the only way in. */
export function gygIdFor(business: string): string | null {
  const w = business.trim().toLowerCase();
  if (w === GYG_DOOR_ID || /arktikum/.test(w)) return GYG_DOOR_ID;
  if (w === GYG_HUSKY_ID || /getyourguide|wonderlapland|sleigh ride/.test(w) || (/husky/.test(w) && !/hankikoira|farm|demo|huskypoint/.test(w))) return GYG_HUSKY_ID;
  return null;
}

/**
 * GetYourGuide, signed in by the owner, the card saved on his machine. Read by hand on 4 December: the tour page with the date in
 * the address, the number of adults, "Continue", "Go to payment", "Pay later", the card typed by the helper. The date and the
 * number of adults are the ones in the call, and the last page must show them or nothing is pressed. "Complete booking" is never
 * pressed before the human's yes.
 */
function getyourguide(id: string, wish: Wish): Target | null {
  const direct = getyourguideDirect(id, wish);
  // The husky tour starts like a person: the home page, the search, the tour from the results. If the search fails the tour address is opened.
  return direct && id === GYG_HUSKY_ID ? { ...direct, recipe: withSearchStart(direct.recipe, "husky sleigh ride Rovaniemi") } : direct;
}

function getyourguideDirect(id: string, wish: Wish): Target | null {
  const t = GYG_TOURS[id as keyof typeof GYG_TOURS];
  if (!t || wish.people < 1 || wish.people > 6) return null;
  const url = `${gygUrl(id)}?date_from={date}`;
  const btn = (x: string) => `button:has-text("${x}")`;
  const row = (word: string, up = 1) => `xpath=//*[normalize-space(text())="${word}"]${"/..".repeat(up)}`;
  const dateUs = new Date(`${wish.date}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
  return {
    key: `getyourguide-${id === GYG_HUSKY_ID ? "husky" : "arktikum"}`,
    operator: t.operator,
    tour: t.tour,
    url,
    hosts: ["getyourguide.com"],
    pricePerPerson: t.price,
    needs: [],
    noTime: true,
    session: true,
    card: true,
    extra: { dateUs, adultsWord: wish.people === 1 ? "1 adult" : `${wish.people} adults` },
    recipe: {
      steps: [
        { do: "goto", url, say: "Opened the ticket page on GetYourGuide for {dateWords}", check: { selector: 'button:has-text("Adult x")' } },
        { do: "count", open: 'button:has-text("Adult x")', field: 'input[type="number"]', up: '[aria-label="Increase quantity of Adults"]', down: '[aria-label="Decrease quantity of Adults"]', apply: btn("Apply"), value: "{people}", then: { unless: btn("Continue"), click: btn("Check availability") }, say: "Set {peopleWords} and checked the date" },
        { do: "click", selector: btn("Continue"), say: "Continued to the checkout", check: { urlHas: "/checkout" } },
        { do: "click", selector: btn("Go to payment"), say: "Went to the payment page (the page is hidden on screen)", check: { urlHas: "/pay" } },
        { do: "click", selector: "#payLater", say: "Chose Pay later: nothing is charged today", check: { selector: btn("Complete booking") } },
        { do: "card", say: "Typed the saved card into the payment form" },
      ],
      expect: ["{dateUs}", "{adultsWord}"],
      read: {
        operator: 'xpath=//*[starts-with(normalize-space(text()),"Provided by")]/..',
        terms: [row("Free cancellation", 1)],
        selection: 'xpath=//*[contains(text(),", 20") and (contains(text(),"opens at") or contains(text(),"starts at"))]',
        prices: row("Due now", 2),
        total: row("Total", 1) + "/..",
        payNow: row("Due now", 2),
      },
      final: { selector: btn("Complete booking"), text: "Complete booking" },
      after: { check: { urlNot: "/pay" }, text: "body", number: "(GYG[A-Z0-9]{9})" },
    },
  };
}

/** The same recipe, but it starts on the home page and searches like a person (10 seconds at most, then the direct address, once). */
export function withSearchStart(recipe: ActRecipe, query: string): ActRecipe {
  const first = recipe.steps[0];
  if (first?.do !== "goto") return recipe;
  const tourId = /t\d+/.exec(first.url)?.[0] ?? "";
  if (!tourId) return recipe;
  const search: ActRecipe["steps"][number] = {
    do: "search",
    home: "https://www.getyourguide.com/",
    input: 'input[placeholder*="Search" i], input[type="search"], [role="searchbox"], input[name="q"]',
    query,
    link: `a[href*="${tourId}"]`,
    tourId,
    say: "Searched on GetYourGuide",
  };
  return { ...recipe, steps: [search, ...recipe.steps] };
}

const hostOfSite = (url?: string) => {
  try {
    return new URL(url ?? "").hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

/** The page and recipe for this business, or null when no recipe exists for it yet. */
export function targetFor(door: Door, wish: Wish): Target | null {
  if (door.id === HUSKY_DOOR_ID) return huskyFarm(door, wish);
  if (hostOfSite(door.website) === "huskypoint.fi") return huskypoint(wish);
  if (door.id === GYG_DOOR_ID || door.id === GYG_HUSKY_ID) return getyourguide(door.id, wish);
  return null;
}
