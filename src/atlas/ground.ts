import { z } from "zod";
import { cached, finnish, getText } from "@/atlas/net";

// Trains to Rovaniemi and the airport bus.
// Train times: Fintraffic's open rail data (digitraffic.fi), licence CC BY 4.0. Prices are not in it: VR
// sells the tickets and its prices move with demand, so the price is "not checked" and the link goes to VR.
// Airport bus: the operator's own ticket list and timetable page.

export const RAIL = {
  source: "Fintraffic / digitraffic.fi",
  licence: "CC BY 4.0",
  licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
  terms: "https://www.digitraffic.fi/en/terms-of-service/",
};
export const VR_URL = "https://www.vr.fi/en";

const STATIONS: [RegExp, string, string][] = [
  [/helsinki|hel\b|vantaa/i, "HKI", "Helsinki"],
  [/tampere|tmp\b/i, "TPE", "Tampere"],
  [/turku|tku\b/i, "TKU", "Turku"],
  [/oulu|oul\b/i, "OL", "Oulu"],
  [/jyv[aä]skyl[aä]/i, "JY", "Jyväskylä"],
  [/sein[aä]joki/i, "SK", "Seinäjoki"],
  [/kemi\b/i, "KEM", "Kemi"],
];

/** The Finnish station a traveller starts from, or Helsinki when they come from abroad. */
export function stationFor(from: string): { code: string; name: string; assumed: boolean } {
  const hit = STATIONS.find(([re]) => re.test(from));
  return hit ? { code: hit[1], name: hit[2], assumed: false } : { code: "HKI", name: "Helsinki", assumed: true };
}

const Row = z.object({ stationShortCode: z.string(), type: z.string(), scheduledTime: z.string() });
const Train = z.object({
  trainNumber: z.number(),
  trainType: z.string(),
  trainCategory: z.string().optional(),
  cancelled: z.boolean().optional(),
  timeTableRows: z.array(Row),
});

export type TrainRide = {
  train: string;
  kind: "night train" | "day train";
  departs: string;
  arrives: string;
  durationMinutes: number;
  changes: 0;
  cancelled: boolean;
};

export function parseTrains(raw: unknown, from: string, to: string): TrainRide[] {
  const list = z.array(z.unknown()).safeParse(raw);
  if (!list.success) return [];
  return list.data
    .flatMap((t) => {
      const p = Train.safeParse(t);
      if (!p.success || (p.data.trainCategory && p.data.trainCategory !== "Long-distance")) return [];
      const dep = p.data.timeTableRows.find((r) => r.stationShortCode === from && r.type === "DEPARTURE");
      const arr = p.data.timeTableRows.findLast((r) => r.stationShortCode === to && r.type === "ARRIVAL");
      if (!dep || !arr) return [];
      const d = Date.parse(dep.scheduledTime);
      const a = Date.parse(arr.scheduledTime);
      if (!(a > d)) return [];
      const df = finnish(d);
      const af = finnish(a);
      return [
        {
          at: d,
          ride: {
            train: `${p.data.trainType} ${p.data.trainNumber}`,
            kind: af.date !== df.date ? ("night train" as const) : ("day train" as const),
            departs: `${df.date} ${df.time}`,
            arrives: `${af.date} ${af.time}`,
            durationMinutes: Math.round((a - d) / 60_000),
            changes: 0 as const,
            cancelled: p.data.cancelled === true,
          },
        },
      ];
    })
    .sort((x, y) => x.at - y.at)
    .map((x) => x.ride);
}

export async function trains(fromCode: string, toCode: string, date: string) {
  const url = `https://rata.digitraffic.fi/api/v1/live-trains/station/${fromCode}/${toCode}?departure_date=${date}`;
  const read = await cached(`trains:${fromCode}:${toCode}:${date}`, 6 * 3600, async () =>
    parseTrains(
      JSON.parse(await getText("digitraffic", `trains ${fromCode} to ${toCode} ${date}`, url, { headers: { "Digitraffic-User": "Findland/findland.app 0.1", "Accept-Encoding": "gzip" }, fixture: "trains-hki-roi.json" })),
      fromCode,
      toCode,
    ),
  );
  return { url, read };
}

const BUS_SHOP = "https://www.airportbus.fi/";
const BUS_TIMES = "https://www.airportbus.fi/pages/timetables";
const BUS_PRODUCTS = "https://www.airportbus.fi/products.json?limit=20";
const Products = z.object({ products: z.array(z.object({ title: z.string(), variants: z.array(z.object({ price: z.string() })).min(1) })) });

// Read from the operator's pages on 4 December 2026. Used when the live read of the ticket list fails.
const BUS_KEPT = { adult: 8, child: 4, santa: 4, readAt: "2026-12-04T08:40:00Z" };

export async function airportBus() {
  const live = await cached("airportbus:tickets", 12 * 3600, async () => {
    const p = Products.parse(JSON.parse(await getText("airportbus.fi", "ticket list", BUS_PRODUCTS, { fixture: "airportbus-products.json" })));
    const price = (re: RegExp) => Number(p.products.find((x) => re.test(x.title))?.variants[0].price);
    const adult = price(/airport express one way.*adult/i);
    const child = price(/airport express one way.*child/i);
    if (!Number.isFinite(adult)) throw new Error("no adult ticket in the list");
    const santa = price(/santa'?s express one way.*adult/i);
    return { adult, child: Number.isFinite(child) ? child : undefined, santa: Number.isFinite(santa) ? santa : undefined };
  });
  const p = live ? { ...live.value, readAt: live.readAt } : BUS_KEPT;
  return {
    name: "Airport Express bus",
    route: "Rovaniemi airport, Santa Claus Village, city centre, railway station",
    priceAdultEur: p.adult,
    priceChild4to12Eur: p.child,
    santasExpressAdultEur: p.santa,
    priceSource: BUS_SHOP,
    priceReadAt: p.readAt,
    priceIsLive: Boolean(live),
    runs: "The operator says: \"The Airport Express bus service meets arriving flights at the airport. The service operates between 9:00 and 21:00.\"",
    pay: "The operator says: \"We do not accept cash on the buses\". Buy the ticket online or by card on the bus.",
    runsSource: BUS_TIMES,
    runsReadAt: "2026-12-04T08:40:00Z",
    duration: "not checked: the operator publishes no journey time",
    afterHours: "A flight that lands after 21:00: the operator's page promises no bus. Taxi prices are not checked.",
    bookingUrl: BUS_SHOP,
  };
}
