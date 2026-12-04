// Finnish wall-clock time to an exact instant. Finland is UTC+2 in winter and UTC+3 in summer (EEST),
// so the offset is read from the time zone database for that date, never assumed.

const ZONE = "Europe/Helsinki";
const fmt = new Intl.DateTimeFormat("en-US", { timeZone: ZONE, timeZoneName: "longOffset" });

function offsetAt(instant: Date): string {
  const name = fmt.formatToParts(instant).find((p) => p.type === "timeZoneName")?.value ?? "";
  const m = name.match(/GMT([+-]\d{2}:\d{2})/);
  return m ? m[1] : "+00:00";
}

/** The UTC offset Finland uses at a local time such as "2027-06-12T10:00" ("+03:00" in summer). */
export function helsinkiOffset(local: string): string {
  const base = local.length === 16 ? `${local}:00` : local.slice(0, 19);
  const first = offsetAt(new Date(`${base}Z`));
  return offsetAt(new Date(`${base}${first}`));
}

/** Adds Finland's offset to a time typed without one; a time that already has an offset is kept as it is. */
export function withHelsinkiOffset(iso: string): string {
  if (/(Z|[+-]\d{2}:?\d{2})$/.test(iso)) return iso;
  const base = iso.length === 16 ? `${iso}:00` : iso;
  return `${base}${helsinkiOffset(base)}`;
}
