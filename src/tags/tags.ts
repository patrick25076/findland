// What each business is like, in fields an assistant can filter on. Built by scripts/keenable/classify.mts
// from the business's own pages. Every value carries the sentence it is based on, the page and the time read.
// A field that is missing is unknown: nothing here is guessed.

export const ACTIVITIES = [
  "husky", "reindeer", "snowmobile", "northern lights", "santa", "ice fishing", "snowshoe or hiking", "skiing", "sauna",
  "ice swimming or floating", "horse riding", "boat or river", "fishing", "bike", "wildlife park", "restaurant", "cafe", "bar",
  "place to stay", "museum or culture", "shop", "wellness or beauty", "taxi or transport", "car rental", "gear rental",
  "photography", "home or car service", "other",
] as const;
export type Activity = (typeof ACTIVITIES)[number];

export const PRICE_BANDS = ["free", "under 50", "50 to 100", "100 to 200", "over 200"] as const;
export type PriceBand = (typeof PRICE_BANDS)[number];

export function priceBand(eur: number): PriceBand {
  if (eur <= 0) return "free";
  if (eur < 50) return "under 50";
  if (eur < 100) return "50 to 100";
  if (eur <= 200) return "100 to 200";
  return "over 200";
}

/** lowest: a price that is the lowest one in the operator's booking system. It can be a child's price, so it is a floor and not the adult price. */
export type Tag<T> = { value: T; evidence: string; sourceUrl: string; readAt: string; lowest?: true };

export type Tags = {
  activity?: Tag<Activity[]>;
  duration?: Tag<{ minHours: number; maxHours: number }>;
  priceFromEur?: Tag<number>;
  priceBand?: Tag<PriceBand>;
  smallChildren?: Tag<"yes" | "no">;
  minimumAge?: Tag<number>;
  setting?: Tag<"indoor" | "outdoor" | "both">;
  hotelPickup?: Tag<"yes" | "no">;
  season?: Tag<"winter" | "summer" | "all year"> & { asWritten?: string };
  languages?: Tag<string[]>;
  groupSizeMax?: Tag<number>;
  needsCar?: Tag<"yes" | "no">;
};

export type TagsFile = {
  town: string;
  builtAt: string;
  how: string;
  counts: {
    businesses: number;
    classified: number;
    pagesRead: number;
    pagesFailed: number;
    factsSourced: number;
    quotesNotOnPage: number;
    keenableRequestsThisRun: number;
    readersDisagreed?: number;
    openai?: {
      model: string;
      businessesDecided: number;
      calls: number;
      usd: number;
      usdPer100Businesses: number | null;
      secondsPer100Businesses: number | null;
      meanMsPerCall: number | null;
      atOnce: number;
      dailyCapUsd: number;
    };
    perField: Record<string, number>;
  };
  doors: Record<string, { name: string; kind?: string; pagesRead: string[]; tags: Tags }>;
};

const KIND_TO_ACTIVITY: [RegExp, Activity][] = [
  [/husky/, "husky"],
  [/reindeer/, "reindeer"],
  [/snowmobile/, "snowmobile"],
  [/northern lights|aurora/, "northern lights"],
  [/ice fishing/, "ice fishing"],
  [/snowshoe|hiking/, "snowshoe or hiking"],
  [/ski/, "skiing"],
  [/sauna/, "sauna"],
  [/horse/, "horse riding"],
  [/restaurant|fast food/, "restaurant"],
  [/cafe/, "cafe"],
  [/\b(pub|bar)\b/, "bar"],
  [/guesthouse|hotel|hostel|cabin|igloo|resort|campsite/, "place to stay"],
  [/museum|attraction|theme park/, "museum or culture"],
  [/hairdresser|beauty|massage|health|dentist|optician|tattoo|cosmetics/, "wellness or beauty"],
  [/taxi|bus charter/, "taxi or transport"],
  [/bike rental|bicycle|rental/, "gear rental"],
  [/photograph/, "photography"],
  [/plumber|electrician|car repair|builder|cleaning|locksmith|glaziery|tyres|laundry/, "home or car service"],
  [/shop|store/, "shop"],
];

/** The activity word for a kind of business from the town file or OpenStreetMap. */
export function activityFromKind(kind?: string): Activity | undefined {
  const k = kind?.toLowerCase();
  return k ? KIND_TO_ACTIVITY.find(([re]) => re.test(k))?.[1] : undefined;
}
