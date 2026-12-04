import type { AvailabilityAlternative } from "@/contracts/availability";
import { readBokun, type BokunDeps, type BokunRead } from "@/availability/bokun";
import { fareharborOpenDays, fareharborPage, readFareharbor } from "@/availability/fareharbor";
import { readJohku } from "@/availability/johku";
import type { AnyOperator as Operator, Product } from "@/availability/operators";

// When the picked tour has no room on the asked day: what else the same operator has. The next two days of the
// same tour, and its other tours of the same kind on the asked day. Read from the same public addresses,
// one request every 2 seconds, and only as far as the time for one answer allows.

const KINDS: [string, RegExp][] = [
  ["husky", /husky|huskies|sled dog|dog sled/i],
  ["reindeer", /reindeer/i],
  ["northern lights", /northern lights|aurora/i],
  ["snowmobile", /snowmobil|snow mobil/i],
  ["ice fishing", /ice fishing/i],
  ["snowshoe", /snowshoe/i],
  ["sauna", /sauna/i],
  ["ski", /\bski/i],
  ["santa", /santa/i],
  ["ice karting", /kart/i],
  ["horse", /horse|riding/i],
];
const SUMMER = /summer|autumn|midnight sun|canoe|kayak|sup\b|berr|mushroom|fatbike|quad/i;
const NOT_A_TOUR = /rental|clothing|gift ?card|transfer|workshop/i;
const words = (s: string) => new Set(s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2));

export const kindsOf = (title: string) => KINDS.filter(([, re]) => re.test(title)).map(([k]) => k);

/** The operator's other tours of the same kind as the picked one, the most alike first. */
export function sameKindTours(op: Operator, picked: Product, date: string): { kind: string; tours: Product[] } {
  const kinds = kindsOf(picked.title);
  if (kinds.length === 0) return { kind: "", tours: [] };
  const month = Number(date.slice(5, 7));
  const winter = month >= 11 || month <= 4;
  const isPrivate = /private/i.test(picked.title);
  const mine = words(picked.title);
  const score = (p: Product) => {
    const shared = kindsOf(p.title).filter((k) => kinds.includes(k)).length;
    const overlap = [...words(p.title)].filter((w) => mine.has(w)).length;
    return shared * 10 + overlap + (/private/i.test(p.title) === isPrivate ? 3 : 0);
  };
  const tours = op.products
    .filter((p) => p.id !== picked.id && kindsOf(p.title).some((k) => kinds.includes(k)))
    .filter((p) => !NOT_A_TOUR.test(p.title) && !(winter && SUMMER.test(p.title)))
    .sort((a, b) => score(b) - score(a));
  return { kind: kinds[0], tours };
}

const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

export type AlternativesDeps = {
  reader: BokunDeps;
  /** Milliseconds left for this answer. */
  timeLeft(): number;
  /** Counts one more read against the day's cap. False: stop reading. */
  takeCheck(): Promise<boolean>;
  /** Called with each other tour that was read, so it can be kept for 15 minutes. */
  onRead?(product: Product, read: BokunRead): Promise<void>;
};

export type Alternatives = { alternatives: AvailabilityAlternative[]; notChecked: string[]; note: string };

// One request to their system, with its 2 second turn, takes about this long.
const ONE_REQUEST_MS = 2_300;

export async function findAlternatives(op: Operator, product: Product, date: string, people: number, read: BokunRead, deps: AlternativesDeps): Promise<Alternatives> {
  const alternatives: AvailabilityAlternative[] = [];
  const parts: string[] = [];
  const nextDays = [addDays(date, 1), addDays(date, 2)];
  const offer = { id: String(product.id), name: product.title };

  // 1. The next two days of the same tour.
  if (op.system !== "fareharbor") {
    // Already in the month their calendar gave us: no extra request.
    const said: string[] = [];
    for (const d of nextDays) {
      const day = read.days?.find((x) => x.date === d);
      if (!day) continue;
      if (day.times.length > 0) {
        alternatives.push({ what: "another day", offer, date: d, times: day.times, total: day.total, currency: day.total !== undefined ? read.currency ?? "EUR" : undefined, bookingUrl: read.bookingUrl });
        said.push(`${d} free at ${day.times.slice(0, 4).join(", ")}${day.total !== undefined ? ` (€${day.total} for ${people})` : ""}`);
      } else if (day.open) {
        alternatives.push({ what: "another day", offer, date: d, times: [], note: `Open for ${people} that day. Times are on their page.`, bookingUrl: read.bookingUrl });
        said.push(`${d} open for ${people} (times on their page)`);
      } else said.push(`${d} no room`);
    }
    if (said.length) parts.push(`The next days for this tour: ${said.join("; ")}.`);
  } else if (deps.timeLeft() > ONE_REQUEST_MS && (await deps.takeCheck())) {
    const open = await fareharborOpenDays(op, product, nextDays[0], nextDays[1], deps.reader).catch(() => null);
    if (open) {
      for (const d of nextDays.filter((x) => open.includes(x))) {
        alternatives.push({ what: "another day", offer, date: d, times: [], note: "Open online that day. Times and seats are on their page.", bookingUrl: fareharborPage(op, product.id) });
      }
      parts.push(
        `The next days for this tour: ${nextDays.map((d) => (open.includes(d) ? `${d} open online (times and seats on their page)` : `${d} not open online`)).join("; ")}.`,
      );
    }
  }

  // 2. The operator's other tours of the same kind, on the asked day.
  const { kind, tours } = sameKindTours(op, product, date);
  const full: string[] = [];
  const notChecked: string[] = [];
  let found = 0;
  for (const p of tours.slice(0, 6)) {
    // Bokun needs two requests for a tour it has not read before, FareHarbor one.
    const need = op.system === "bokun" ? 2 * ONE_REQUEST_MS : ONE_REQUEST_MS;
    if (found >= 2 || full.length + found >= 3 || deps.timeLeft() < need || !(await deps.takeCheck())) {
      notChecked.push(p.title);
      continue;
    }
    const r = await (
      op.system === "bokun"
        ? readBokun(op, p, date, people, deps.reader)
        : op.system === "fareharbor"
          ? readFareharbor(op, p, date, people, deps.reader, { price: false })
          : readJohku(op, p, date, people, deps.reader, { price: false })
    ).catch(() => null);
    if (!r) {
      notChecked.push(p.title);
      continue;
    }
    await deps.onRead?.(p, r).catch(() => {});
    const free = r.times.filter((t) => t.free);
    if (r.available && free.length > 0) {
      found++;
      alternatives.push({
        what: "another tour",
        offer: { id: String(p.id), name: r.offer.name },
        date,
        times: free.map((t) => t.time),
        seatsLeft: free[0].seatsLeft,
        pricePerPerson: r.pricePerPerson,
        total: r.total,
        currency: r.currency,
        bookingUrl: r.bookingUrl,
      });
      parts.push(`Also from ${op.name} on ${date}: "${r.offer.name}" is free at ${free.slice(0, 4).map((t) => t.time).join(", ")}${r.total !== undefined ? ` (€${r.total} for ${people})` : ""}.`);
    } else full.push(r.offer.name);
  }
  if (full.length) parts.push(`We also read ${full.map((n) => `"${n}"`).join(" and ")}: no room for ${people} on ${date} either.`);
  if (notChecked.length) parts.push(`Other ${kind} tours they sell, not read yet: ${notChecked.slice(0, 4).map((n) => `"${n}"`).join(", ")}${notChecked.length > 4 ? ` and ${notChecked.length - 4} more` : ""}.`);
  return { alternatives, notChecked: notChecked.slice(0, 8), note: parts.join(" ") };
}
