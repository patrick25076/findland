import { z } from "zod";
import { RAIL, VR_URL, airportBus, stationFor, trains } from "@/atlas/ground";
import { KiwiStop, searchFlights, type KiwiAnswer, type KiwiItinerary } from "@/atlas/kiwi";
import { addDays, finnish, isIsoDate } from "@/atlas/net";

export const GetThereInput = z.object({
  from: z.string().min(2).max(60).describe('Where the trip starts: a city or an airport code, e.g. "London", "HEL", "Tampere"'),
  date: z.string().optional().describe("Day of travel to Rovaniemi, YYYY-MM-DD. Default: tomorrow"),
  dateTo: z.string().optional().describe("Optional latest day of travel, YYYY-MM-DD, when the day is flexible (at most 7 days after date)"),
  returnDate: z.string().optional().describe("Optional day of the trip back, YYYY-MM-DD"),
  people: z.number().int().min(1).max(9).optional().describe("How many people travel. Default 1"),
});

const KIWI_SOURCE = { source: "Kiwi.com flight search", sourceUrl: "https://mcp.kiwi.com/" };
const QUOTE = "A flight price is a quote from the moment it was read. It can change or sell out before you pay: check the final price on the booking page.";

function legView(leg: NonNullable<KiwiItinerary["inbound"]>) {
  return {
    route: leg.route.join(" to "),
    departs: leg.departureTime.slice(0, 16).replace("T", " "),
    arrives: leg.arrivalTime.slice(0, 16).replace("T", " "),
    durationMinutes: Math.round(leg.durationSeconds / 60),
    changes: leg.stops,
    airlines: [...new Set(leg.segments.map((s) => s.carrierName).filter(Boolean))].join(", ") || undefined,
    flights: leg.segments.map((s) => s.flightNumber).filter(Boolean).join(", ") || undefined,
  };
}

function flightView(label: string, it: KiwiItinerary, people: number, readAt: string) {
  const b = it.baggage;
  return {
    label,
    priceTotalEur: it.price,
    pricePerPersonEur: Math.round((it.price / people) * 100) / 100,
    people,
    out: legView(it.outbound),
    back: it.inbound ? legView(it.inbound) : undefined,
    bagsIncludedForAll: b ? `${b.personalItem ?? 0} small bags, ${b.cabinBag ?? 0} cabin bags, ${b.checkedBag ?? 0} checked bags` : "not stated",
    bookingUrl: it.bookingUrl,
    ...KIWI_SOURCE,
    readAt,
  };
}

const changesOf = (it: KiwiItinerary) => it.outbound.stops + (it.inbound?.stops ?? 0);

/** At most three: the cheapest, the fastest, and the cheapest with no change when that is another one. */
export function pickFlights(answer: KiwiAnswer, people: number) {
  const all = answer.itineraries;
  if (all.length === 0) return [];
  const cheapest = [...all].sort((a, b) => a.price - b.price || a.totalDurationSeconds - b.totalDurationSeconds)[0];
  const fastest = [...all].sort((a, b) => a.totalDurationSeconds - b.totalDurationSeconds || a.price - b.price)[0];
  const direct = [...all].filter((i) => changesOf(i) === 0).sort((a, b) => a.price - b.price)[0];
  const picks: [string, KiwiItinerary][] = [["cheapest", cheapest]];
  if (fastest.id !== cheapest.id) picks.push(["fastest", fastest]);
  if (direct && !picks.some(([, i]) => i.id === direct.id)) picks.push(["cheapest with no change", direct]);
  return picks.map(([label, it]) => flightView(label, it, people, answer.readAt));
}

export type GetThereDeps = { search: typeof searchFlights; now: () => number };

const isRovaniemi = (s: string) => /rovaniemi|\brvn\b/i.test(s);

// Read-only. The ways to reach Rovaniemi: flights with a quoted price, trains with real times, the airport bus.
export async function getThere(input: z.infer<typeof GetThereInput>, deps: Partial<GetThereDeps> = {}) {
  const d: GetThereDeps = { search: searchFlights, now: () => Date.now(), ...deps };
  const today = finnish(d.now()).date;
  const people = input.people ?? 1;
  const date = input.date ?? addDays(today, 1);
  for (const [name, v] of [["date", date], ["dateTo", input.dateTo], ["returnDate", input.returnDate]] as const) {
    if (v !== undefined && !isIsoDate(v)) return { error: `${name} must be a day written as YYYY-MM-DD.` };
  }
  if (date < today) return { error: `${date} is in the past. Today is ${today} in Finland.` };
  if (date > addDays(today, 330)) return { error: "Flights and trains are on sale for about 11 months ahead. Give an earlier date." };
  if (input.dateTo && (input.dateTo < date || input.dateTo > addDays(date, 7))) return { error: "dateTo must be on or up to 7 days after date." };
  if (input.returnDate && input.returnDate < (input.dateTo ?? date)) return { error: "returnDate must be on or after the day of travel." };
  if (isRovaniemi(input.from)) return { error: "The trip already starts in Rovaniemi. Give the city or airport you travel from." };

  const station = stationFor(input.from);
  const [flightRead, there, back, bus] = await Promise.all([
    d
      .search({ from: input.from.trim(), to: "RVN", date, dateTo: input.dateTo, returnDate: input.returnDate, adults: people })
      .then((a) => ({ ok: true as const, a }))
      .catch((e: unknown) => ({ ok: false as const, why: e instanceof KiwiStop ? e.message : e instanceof Error ? e.message : "The flight search failed." })),
    trains(station.code, "ROI", date),
    input.returnDate ? trains("ROI", station.code, input.returnDate) : Promise.resolve(null),
    airportBus(),
  ]);

  const options = flightRead.ok ? pickFlights(flightRead.a, people) : [];
  const flights = flightRead.ok
    ? options.length > 0
      ? {
          status: "ok" as const,
          note: `${flightRead.a.itineraries.length} flights found to Rovaniemi airport (RVN) for ${people} ${people === 1 ? "person" : "people"}. priceTotalEur is for everybody together${input.returnDate ? ", there and back" : ", one way"}. ${QUOTE}`,
          options,
        }
      : { status: "none" as const, note: `Kiwi.com found no flight from "${input.from}" to Rovaniemi (RVN) on ${date}. Try another day, or fly to Helsinki and take the train.`, options, ...KIWI_SOURCE, readAt: flightRead.a.readAt }
    : { status: "not_checked" as const, note: `Flight prices were not checked. ${flightRead.why} Do not guess a price.`, options, searchUrl: "https://www.kiwi.com/" };

  const trainView = (r: Awaited<ReturnType<typeof trains>>, fromName: string, toName: string, day: string) => ({
    route: `${fromName} to ${toName}`,
    date: day,
    status: r.read ? (r.read.value.length > 0 ? ("ok" as const) : ("none" as const)) : ("not_checked" as const),
    note: r.read
      ? r.read.value.length > 0
        ? `${r.read.value.length} direct trains on ${day}. Times are the planned timetable in Finnish time.`
        : `No direct train in the open timetable for ${day}. The timetable may not be published yet for that day: look at VR.`
      : "The train timetable could not be read right now. Look at VR.",
    rides: r.read?.value ?? [],
    price: "not checked: VR sells the tickets and its prices change with demand. See the price on VR's site.",
    bookingUrl: VR_URL,
    source: RAIL.source,
    licence: RAIL.licence,
    sourceUrl: r.url,
    readAt: r.read?.readAt,
  });

  return {
    to: "Rovaniemi",
    from: input.from,
    date,
    dateTo: input.dateTo,
    returnDate: input.returnDate,
    people,
    dateAssumed: input.date ? undefined : "No date was given, so tomorrow was used. Ask the user for the real day.",
    flights,
    trains: {
      note: station.assumed
        ? "Trains are shown from Helsinki: from abroad, the usual way by rail is a flight to Helsinki and then the day train or the night train."
        : `Trains are shown from ${station.name}.`,
      there: trainView(there, station.name, "Rovaniemi", date),
      back: back && input.returnDate ? trainView(back, "Rovaniemi", station.name, input.returnDate) : undefined,
      rangeNote: input.dateTo ? `Train times are for ${date} only, not for the whole range.` : undefined,
    },
    airportBus: bus,
    thin: [
      "Train prices are not checked.",
      "Taxi prices and the way from the railway station to a hotel are not checked.",
      flights.status === "ok" ? "Only the cheapest and fastest of the flights found are listed." : "No flight price in this answer.",
    ],
    credits: [
      "Flight prices: Kiwi.com flight search.",
      `Train times: ${RAIL.source}, licence ${RAIL.licence} (${RAIL.licenceUrl}). Only the trains between the two stations were kept.`,
      "Airport bus: the operator's own pages at airportbus.fi.",
    ],
  };
}
