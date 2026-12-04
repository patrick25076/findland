// THE ONE PLACE FOR PRICES. Change `cents` and ship: the next checkout uses the new price.
// Whole euro cents. CREEM takes 100 (1.00 euro) as the lowest price. The price includes VAT.

export const PRICES = {
  pass: {
    cents: 500,
    name: "Findland Pass",
    description:
      "Software access for one traveller, valid 30 days: unlimited live availability checks and price history in the Findland connector, " +
      "and an email on a night when the northern lights outlook for Rovaniemi turns good, if you ask for it at checkout.",
  },
  listing: {
    cents: 1900,
    name: "Findland claimed listing, winter season 2026 to 2027",
    description:
      "Software access for one business until 30 April 2027: your own booking link and phone, confirmed by you, shown in the Findland connector as " +
      "confirmed by the business, and your listing shown first within its own category, always labelled as featured.",
  },
} as const;

export type ProductKind = keyof typeof PRICES;
export const isProductKind = (v: unknown): v is ProductKind => typeof v === "string" && v in PRICES;

export const euros = (cents: number) => (cents % 100 === 0 ? `${cents / 100}` : (cents / 100).toFixed(2));
export const priceLabel = (kind: ProductKind) => `${euros(PRICES[kind].cents)} euros`;

export const PASS_DAYS = 30;
export const LISTING_ENDS = "2027-04-30";
// Free use when PASS_GATE is on.
export const FREE_CHECKS_PER_DAY = 3;
