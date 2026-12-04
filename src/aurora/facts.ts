// What was read from the publishers' own pages on 4 December 2026, each with its address. Nothing here is a live number.

export const READ_AT = "2026-12-04T08:00:00Z";

export type AuroraPlace = { name: string; lat: number; lng: number; hasTownData: boolean };

export const PLACES: AuroraPlace[] = [
  { name: "Rovaniemi", lat: 66.5, lng: 25.73, hasTownData: true },
  { name: "Sodankylä", lat: 67.42, lng: 26.59, hasTownData: false },
  { name: "Levi", lat: 67.8, lng: 24.81, hasTownData: false },
  { name: "Ylläs", lat: 67.57, lng: 24.2, hasTownData: false },
  { name: "Luosto", lat: 67.15, lng: 26.9, hasTownData: false },
  { name: "Saariselkä", lat: 68.42, lng: 27.41, hasTownData: false },
  { name: "Inari", lat: 68.91, lng: 27.03, hasTownData: false },
  { name: "Kilpisjärvi", lat: 69.05, lng: 20.79, hasTownData: false },
  { name: "Kemi", lat: 65.74, lng: 24.56, hasTownData: false },
  { name: "Kuusamo", lat: 65.96, lng: 29.19, hasTownData: false },
];

const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[^a-z]/g, "");

export function findPlace(name?: string): AuroraPlace | null {
  if (!name) return PLACES[0];
  const want = plain(name);
  return PLACES.find((p) => want.includes(plain(p.name))) ?? null;
}

// Magnetic latitude of the Finnish magnetometer stations, from Table 1 of Kauristie and others (Finnish
// Meteorological Institute), "Forecasting auroras from regional and global magnetic field measurements", 2016.
export const FMI_STATIONS_SOURCE = "https://gi.copernicus.org/articles/5/253/2016/";
const STATIONS: [geoLat: number, magLat: number][] = [
  [60.5, 56.9],
  [62.25, 58.7],
  [64.52, 61.0],
  [67.37, 63.9],
  [68.02, 64.7],
  [69.76, 66.3],
];

/** Magnetic latitude for a place in Finland, read off between the two nearest FMI stations. */
export function magneticLatitude(lat: number): number {
  const s = STATIONS;
  const i = Math.max(1, Math.min(s.length - 1, s.findIndex(([g]) => g >= lat) === -1 ? s.length - 1 : s.findIndex(([g]) => g >= lat)));
  const [g0, m0] = s[i - 1];
  const [g1, m1] = s[i];
  return m0 + ((lat - g0) / (g1 - g0)) * (m1 - m0);
}

// NOAA: "At Kp = 0, the equator ward edge of the auroral oval is approximately 66 degrees. And it moves
// equatorward about 2 degrees for each level of Kp." In magnetic latitude, and approximate.
export const NOAA_KP_RULE_SOURCE = "https://www.swpc.noaa.gov/content/tips-viewing-aurora";

/** The Kp at which the edge of the aurora band reaches this magnetic latitude, by NOAA's rule. */
export function kpForOverhead(magLat: number): number {
  return Math.max(0, Math.round(((66 - magLat) / 2) * 10) / 10);
}

export function thresholdFor(place: AuroraPlace) {
  const magLat = Math.round(magneticLatitude(place.lat) * 10) / 10;
  const kp = kpForOverhead(magLat);
  return {
    magneticLatitude: magLat,
    kpForOverhead: kp,
    line:
      `${place.name} sits at about ${magLat} degrees magnetic latitude. By NOAA's rule the edge of the aurora band is at 66 degrees when Kp is 0 ` +
      `and moves 2 degrees south for each step of Kp, so Kp ${kp} or more puts the band over ${place.name}. Below that the aurora is still there, lower in the northern sky. ` +
      `The well known "you need Kp 5" rule is for places far to the south and does not apply here. NOAA calls its own rule approximate.`,
    local:
      "Local measure: FMI's R-index at the nearest magnetometer. FMI sets two limits for each station. Above the lower one there is a 50 % chance of weak aurora, " +
      "above the upper one a 50 % chance of strong aurora and a much higher chance of some aurora. The limits come with the live reading.",
    sources: [
      { about: "Kp and the edge of the aurora band", url: NOAA_KP_RULE_SOURCE, publisher: "NOAA Space Weather Prediction Center", readAt: READ_AT },
      { about: "magnetic latitude of the Finnish stations", url: FMI_STATIONS_SOURCE, publisher: "Finnish Meteorological Institute (Kauristie and others, 2016), open access", readAt: READ_AT },
      { about: "what the two R-index limits mean", url: "https://space.fmi.fi/image/realtime/SSA/r-index/information/", publisher: "Finnish Meteorological Institute", readAt: READ_AT },
    ],
  };
}

// FMI's own numbers for how often aurora is seen on a dark and cloudless night.
export const FMI_HOW_OFTEN = {
  url: "https://en.ilmatieteenlaitos.fi/auroras-in-finland",
  urlFi: "https://www.ilmatieteenlaitos.fi/missa-ja-milloin",
  publisher: "Finnish Meteorological Institute",
  readAt: READ_AT,
  rows: [
    { where: "Kilpisjärvi", share: 0.75, words: "75 % of nights" },
    { where: "Lapland ski resorts (Ylläs, Levi, Saariselkä) and Sodankylä", share: 0.5, words: "roughly 50 % of nights, every second night at Sodankylä" },
    { where: "Oulu and Kuusamo", share: 0.25, words: "roughly 25 % of nights" },
    { where: "South coast (Helsinki, Turku)", share: 0.03, words: "once a month on average" },
  ],
  hours: "FMI: the typical time is midnight and a couple of hours before and after. In Lapland the chance passes 50 % at about 21:00, peaks at about 23:30 and drops under 50 % at 4 to 5 in the morning.",
  season:
    "FMI: auroras occur quite evenly through the year, slightly more in spring and autumn. The best months are February to March and September to October. " +
    "Counting the weather too, the best time in northern Finland is March and early April.",
  age: "FMI says these statistics rest mainly on observations from the 1990s, and that in quiet years (2006 to 2009) the numbers were lower.",
};

/** FMI's share of dark, clear nights with aurora for a latitude: a range, because FMI gives it only for a few places. */
export function shareOfClearNights(lat: number): { low: number; high: number; words: string } {
  if (lat >= 68.8) return { low: 0.65, high: 0.75, words: "about three nights in four (FMI, Kilpisjärvi and Utsjoki)" };
  if (lat >= 67.3) return { low: 0.5, high: 0.5, words: "about every second night (FMI, Sodankylä and the Lapland ski resorts)" };
  if (lat >= 66) return { low: 0.25, high: 0.5, words: "between one night in four (FMI, Oulu and Kuusamo) and one in two (FMI, Sodankylä). FMI gives no number for this place itself" };
  return { low: 0.25, high: 0.25, words: "about one night in four (FMI, Oulu and Kuusamo)" };
}

export const BEST_MONTHS_FMI = new Set([2, 3, 9, 10]);
