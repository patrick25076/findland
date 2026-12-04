// THE ONE PLACE FOR PRICES. Change `cents` and ship: the next checkout uses the new price.
// Whole euro cents. CREEM takes 100 (1.00 euro) as the lowest price. The price includes VAT.

export const PRICES = {
  pass: {
    cents: 500,
    name: "Findland Pass",
    description:
      "Software access for one traveller, valid 30 days: unlimited live availability checks and price history of Rovaniemi tours in the Findland connector for AI assistants.",
  },
  listing: {
    cents: 1900,
    name: "Findland claimed listing, winter season 2026 to 2027",
    description:
      "Software access for one business until 30 April 2027: you set your own booking link and phone number for your Findland listing, " +
      "and AI assistants show them to travellers as confirmed by the business.",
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
