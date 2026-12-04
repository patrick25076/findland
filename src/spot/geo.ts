// Small geometry helpers. All distances are straight lines on the ground, in kilometres.

export const CENTRE = { lat: 66.5, lng: 25.73 };
const KM_LAT = 111.2;
export const kmLng = (lat: number) => 111.32 * Math.cos((lat * Math.PI) / 180);

export type Pt = { lat: number; lng: number };

export const km = (a: Pt, b: Pt) => Math.hypot((a.lat - b.lat) * KM_LAT, (a.lng - b.lng) * kmLng((a.lat + b.lat) / 2));

/** Bearing from a to b in degrees, 0 = north. */
export const bearing = (a: Pt, b: Pt) => {
  const deg = (Math.atan2((b.lng - a.lng) * kmLng((a.lat + b.lat) / 2), (b.lat - a.lat) * KM_LAT) * 180) / Math.PI;
  return (deg + 360) % 360;
};

const POINTS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
export const compass = (deg: number) => POINTS[Math.round(deg / 45) % 8];

/** A place rounded to about 1 km (0.01 degree), the finest a location is ever written down or put in a link. */
export const round1km = (p: Pt) => ({ lat: Math.round(p.lat * 100) / 100, lng: Math.round(p.lng * 100) / 100 });

export const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export const hhmm = (ms: number) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Helsinki", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(ms));

/** The Finnish date of a moment, YYYY-MM-DD. */
export const fiDate = (ms: number) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Helsinki" }).format(new Date(ms));
