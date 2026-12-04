// What a stranger may send to a tool: no text longer than a sane length, no date in the past.
// Returns a plain sentence for the assistant, or null when the input is fine.

const MAX_TEXT = 300;
const MAX_BY_FIELD: Record<string, number> = { doorId: 120, bookingId: 120, guestName: 80, town: 60, idempotencyKey: 120, when: 40, date: 40 };
// Tools whose date is a plan for the future. A price history or a past night is a fair question elsewhere.
const FUTURE_ONLY = new Set(["find_businesses", "request_booking", "check_availability"]);
const DATE_FIELDS = new Set(["when", "date"]);

function helsinkiNow(now: Date): string {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Helsinki",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .format(now)
    .replace(" ", "T");
}

/** True when the time has passed in Finland. A date alone is past only when the whole day is over. */
export function isPast(value: string, now = new Date()): boolean {
  const local = helsinkiNow(now);
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value < local.slice(0, 10);
  const m = value.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})/);
  if (!m) return false;
  if (/(Z|[+-]\d{2}:?\d{2})$/.test(value)) {
    const t = Date.parse(value);
    return Number.isFinite(t) && t < now.getTime();
  }
  return m[1] < local;
}

export function inputProblem(tool: string, input: unknown, now = new Date()): string | null {
  if (!input || typeof input !== "object") return null;
  for (const [field, value] of Object.entries(input as Record<string, unknown>)) {
    if (typeof value !== "string") continue;
    const max = MAX_BY_FIELD[field] ?? MAX_TEXT;
    if (value.length > max) return `The text in "${field}" is too long: at most ${max} characters. Shorten it and call again.`;
    if (FUTURE_ONLY.has(tool) && DATE_FIELDS.has(field) && isPast(value, now)) {
      return `The time in "${field}" (${value}) is in the past. It is now ${helsinkiNow(now)} in Finland. Ask the user for a time that is still to come.`;
    }
  }
  return null;
}
