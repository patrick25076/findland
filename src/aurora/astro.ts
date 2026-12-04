// Sun and moon positions from the short formulas on Astronomy Answers (https://aa.quae.nl/en/reken/zonpositie.html
// and https://aa.quae.nl/en/reken/hemelpositie.html), the same ones the open-source SunCalc library uses.
// Written fresh here. Good to about half a degree, which is enough to say "dark" and "moon up".

const RAD = Math.PI / 180;
const DAY_MS = 86_400_000;
const OBLIQUITY = RAD * 23.4397;

const days = (ms: number) => ms / DAY_MS - 0.5 + 2440588 - 2451545;
const rightAscension = (l: number, b: number) => Math.atan2(Math.sin(l) * Math.cos(OBLIQUITY) - Math.tan(b) * Math.sin(OBLIQUITY), Math.cos(l));
const declination = (l: number, b: number) => Math.asin(Math.sin(b) * Math.cos(OBLIQUITY) + Math.cos(b) * Math.sin(OBLIQUITY) * Math.sin(l));
const altitude = (h: number, phi: number, dec: number) => Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(h));
const siderealTime = (d: number, lw: number) => RAD * (280.16 + 360.9856235 * d) - lw;

function sunCoords(d: number) {
  const m = RAD * (357.5291 + 0.98560028 * d);
  const c = RAD * (1.9148 * Math.sin(m) + 0.02 * Math.sin(2 * m) + 0.0003 * Math.sin(3 * m));
  const l = m + c + RAD * 102.9372 + Math.PI;
  return { dec: declination(l, 0), ra: rightAscension(l, 0) };
}

function moonCoords(d: number) {
  const l = RAD * (218.316 + 13.176396 * d);
  const m = RAD * (134.963 + 13.064993 * d);
  const f = RAD * (93.272 + 13.22935 * d);
  const lng = l + RAD * 6.289 * Math.sin(m);
  const lat = RAD * 5.128 * Math.sin(f);
  return { ra: rightAscension(lng, lat), dec: declination(lng, lat), dist: 385001 - 20905 * Math.cos(m) };
}

export type Place = { lat: number; lng: number };

/** Height of the sun above the horizon in degrees. Negative: below. */
export function sunAltitude(ms: number, p: Place): number {
  const d = days(ms);
  const c = sunCoords(d);
  return altitude(siderealTime(d, RAD * -p.lng) - c.ra, RAD * p.lat, c.dec) / RAD;
}

/** Height of the moon above the horizon in degrees. Negative: below. */
export function moonAltitude(ms: number, p: Place): number {
  const d = days(ms);
  const c = moonCoords(d);
  return altitude(siderealTime(d, RAD * -p.lng) - c.ra, RAD * p.lat, c.dec) / RAD;
}

/** How much of the moon's disc is lit (0 to 1) and whether it is growing. */
export function moonLit(ms: number): { fraction: number; waxing: boolean } {
  const d = days(ms);
  const s = sunCoords(d);
  const m = moonCoords(d);
  const sunDist = 149_598_000;
  const phi = Math.acos(Math.sin(s.dec) * Math.sin(m.dec) + Math.cos(s.dec) * Math.cos(m.dec) * Math.cos(s.ra - m.ra));
  const inc = Math.atan2(sunDist * Math.sin(phi), m.dist - sunDist * Math.cos(phi));
  const angle = Math.atan2(
    Math.cos(s.dec) * Math.sin(s.ra - m.ra),
    Math.sin(s.dec) * Math.cos(m.dec) - Math.cos(s.dec) * Math.sin(m.dec) * Math.cos(s.ra - m.ra),
  );
  return { fraction: (1 + Math.cos(inc)) / 2, waxing: angle < 0 };
}

export function moonPhaseName(fraction: number, waxing: boolean): string {
  if (fraction < 0.03) return "new moon";
  if (fraction > 0.97) return "full moon";
  if (fraction < 0.4) return waxing ? "growing crescent" : "shrinking crescent";
  if (fraction <= 0.6) return waxing ? "half moon, growing" : "half moon, shrinking";
  return waxing ? "nearly full, growing" : "nearly full, shrinking";
}

/** The times between from and to when the value of f crosses the level, found on a 5 minute grid. */
export function crossings(from: number, to: number, f: (ms: number) => number, level: number): { at: number; rising: boolean }[] {
  const step = 5 * 60_000;
  const out: { at: number; rising: boolean }[] = [];
  let prev = f(from) - level;
  for (let t = from + step; t <= to; t += step) {
    const cur = f(t) - level;
    if (prev < 0 !== cur < 0) out.push({ at: t - step + (step * Math.abs(prev)) / (Math.abs(prev) + Math.abs(cur)), rising: cur >= 0 });
    prev = cur;
  }
  return out;
}
