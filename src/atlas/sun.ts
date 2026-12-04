import { crossings, sunAltitude } from "@/aurora/astro";
import { finnish } from "@/atlas/net";

// Daylight for one day. sunTimes is adapted from lib/sun.ts of the owner's Atlas project (NOAA solar
// equations, right to a few minutes). Usable light (the sun less than 6 degrees under the horizon) uses the
// sun height that the aurora tool already computes.

const rad = Math.PI / 180;

/** Sunrise and sunset in epoch ms for the day of the given noon, or null when the sun does not cross the horizon. */
export function sunTimes(lat: number, lon: number, noonMs: number): { sunrise: number; sunset: number } | null {
  const julian = noonMs / 86_400_000 + 2440587.5;
  const day = Math.floor(julian - 2451545 + 0.0008);
  const meanSolarTime = day - lon / 360;
  const meanAnomaly = (357.5291 + 0.98560028 * meanSolarTime) % 360;
  const centre = 1.9148 * Math.sin(meanAnomaly * rad) + 0.02 * Math.sin(2 * meanAnomaly * rad) + 0.0003 * Math.sin(3 * meanAnomaly * rad);
  const eclipticLon = (meanAnomaly + centre + 180 + 102.9372) % 360;
  const transit = 2451545 + meanSolarTime + 0.0053 * Math.sin(meanAnomaly * rad) - 0.0069 * Math.sin(2 * eclipticLon * rad);
  const declination = Math.asin(Math.sin(eclipticLon * rad) * Math.sin(23.4397 * rad));
  const cosHour = (Math.sin(-0.833 * rad) - Math.sin(lat * rad) * Math.sin(declination)) / (Math.cos(lat * rad) * Math.cos(declination));
  if (cosHour < -1 || cosHour > 1) return null;
  const hourAngle = Math.acos(cosHour) / rad / 360;
  const toMs = (jd: number) => (jd - 2440587.5) * 86_400_000;
  return { sunrise: toMs(transit - hourAngle), sunset: toMs(transit + hourAngle) };
}

const hm = (minutes: number) => `${Math.floor(minutes / 60)} h ${String(Math.round(minutes % 60)).padStart(2, "0")} min`;

export function daylight(place: { lat: number; lng: number }, date: string) {
  // Finland is 2 or 3 hours ahead of UTC, so 10:00 UTC is around midday there.
  const noon = Date.parse(`${date}T10:00:00Z`);
  const sun = sunTimes(place.lat, place.lng, noon);
  const light = crossings(noon - 12 * 3_600_000, noon + 12 * 3_600_000, (ms) => sunAltitude(ms, place), -6);
  const from = light.find((c) => c.rising);
  const to = light.find((c) => !c.rising && (!from || c.at > from.at));
  const sunUp = sun ? (sun.sunset - sun.sunrise) / 60_000 : 0;
  const neverDark = light.length === 0 && sunAltitude(noon, place) > -6;
  return {
    sunrise: sun ? finnish(sun.sunrise).time : null,
    sunset: sun ? finnish(sun.sunset).time : null,
    sunUp: sun ? hm(sunUp) : sunAltitude(noon, place) > 0 ? "the sun does not set" : "the sun does not rise",
    usableLightFrom: from ? finnish(from.at).time : null,
    usableLightTo: to ? finnish(to.at).time : null,
    line: sun
      ? `Sun up ${finnish(sun.sunrise).time} to ${finnish(sun.sunset).time} (${hm(sunUp)}).${from && to ? ` Enough light to be outside without a lamp from about ${finnish(from.at).time} to ${finnish(to.at).time}.` : ""}`
      : neverDark || sunAltitude(noon, place) > 0
        ? "The sun does not set on this day."
        : `The sun does not rise on this day.${from && to ? ` Twilight gives some light from about ${finnish(from.at).time} to ${finnish(to.at).time}.` : ""}`,
    basis: "Computed from the sun's position (NOAA solar equations), right to a few minutes. Not read from a feed.",
  };
}
