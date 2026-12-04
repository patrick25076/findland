import type { ActRecipe } from "../../browser/boat/act-remote";
import type { Door } from "@/contracts/door";
import { HUSKY_DOOR_ID, HUSKY_URL } from "@/demo-husky/farm";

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

/** The page and recipe for this business, or null when no recipe exists for it yet. */
export function targetFor(door: Door, wish: Wish): Target | null {
  if (door.id === HUSKY_DOOR_ID) return huskyFarm(door, wish);
  return null;
}
