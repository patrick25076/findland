// Second pass for the weakest field: "how does this business take bookings". For every business whose profile
// says "unknown", Keenable search finds its booking or contact pages and SELECT answers one question about them.
// An answer is kept only with the sentence it rests on. SELECT checks that sentence against the page.
// Run:  pnpm dlx tsx --env-file-if-exists=.env.local scripts/tours/booking-pass.ts --max 100
// Keeps data/towns/rovaniemi.tours.booking.json. `scripts/tours/build.ts --apply` puts the answers on the doors.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import type { BookingMethod } from "@/contracts/door";
import { TownSchema, type TownDoor } from "@/town/town";
import { quote, selectRows } from "./select-rows";

const args = process.argv.slice(2);
const max = args.includes("--max") ? Number(args[args.indexOf("--max") + 1]) : 100;
const slug = "rovaniemi";
const PER_SECOND = 4;
const AT_ONCE = 2;
const STORE = `data/towns/${slug}.tours.booking.json`;

export type BookingAnswer = { at: string; bookingMethod: BookingMethod; evidence?: string; sourceUrl?: string; bookingUrl?: string; note?: string };
type Saved = { credits: { searches: number; pages: number }; selectQueries?: number; doors: Record<string, BookingAnswer> };
const saved: Saved = existsSync(STORE) ? JSON.parse(readFileSync(STORE, "utf8")) : { credits: { searches: 0, pages: 0 }, doors: {} };

// The one question, asked of every booking or contact page in one SELECT query. SELECT checks the quoted
// sentence against the page itself.
function questionSql(urls: string[]): string {
  return `SELECT url,
  b.booking_method AS booking_method,
  array_to_string(b.booking_method_evidence, ' | ') AS booking_evidence,
  b.booking_link AS booking_link
FROM (
  SELECT url,
    SEM_EXTRACT(
      content,
      'how a customer books, reserves or orders from the business that owns this page',
      booking_method := 'one word out of: online, form, email, phone. online means the page has a booking calendar, a web shop, a table reservation widget or a book now link to a booking system. form means the page asks to fill in a contact, enquiry or quote form. email means the page asks to send an email. phone means the page asks to call or gives only a phone number for bookings',
      booking_link := 'address of the booking system, web shop or form the page links to',
      evidence := 'per_field'
    ) AS b
  FROM WEB_FETCH(
    ${urls.map(quote).join(",\n    ")}
  )
)`;
}

const stamps: number[] = [];
async function acquire() {
  for (;;) {
    const now = Date.now();
    while (stamps.length && now - stamps[0] >= 1000) stamps.shift();
    if (stamps.length < PER_SECOND) return void stamps.push(now);
    await new Promise((r) => setTimeout(r, 1000 - (now - stamps[0]) + 5));
  }
}
let stop: string | undefined;
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (!/^https:\/\/[a-z.]*keenable\.ai\//.test(url)) return realFetch(input, init);
  await acquire();
  const res = await realFetch(input, init);
  if (res.status === 402) stop = "Keenable answered 402: out of credits";
  if (res.ok && url.includes("/v1/search")) saved.credits.searches += 1;
  if (res.ok && url.includes("/v1/fetch") && typeof init?.body === "string") {
    try {
      saved.credits.pages += (JSON.parse(init.body).urls ?? []).length;
    } catch {}
  }
  return res;
}) as typeof fetch;

const BOOKING_WORDS = /book|varaa|varau|reserv|tilaa|order|call|soita|puh|tel|email|sähköposti|@|form|lomake|contact|yhtey|buy|osta|shop|kauppa/i;
function bestEvidence(joined: string | null): string | undefined {
  const parts = (joined ?? "").split(" | ").map((x) => x.trim()).filter(Boolean);
  return (parts.find((x) => BOOKING_WORDS.test(x)) ?? parts[0])?.slice(0, 300);
}

const METHODS = new Set(["online", "form", "email", "phone"]);
const hostOf = (u: string) => new URL(u).hostname.toLowerCase().replace(/^www\./, "");

async function main() {
  const town = TownSchema.parse(JSON.parse(readFileSync(`data/towns/${slug}.merged.json`, "utf8")));
  const toursPath = `data/towns/${slug}.tours.json`;
  const tours = existsSync(toursPath) ? JSON.parse(readFileSync(toursPath, "utf8")) : { doors: [], updates: {} };
  const doors: TownDoor[] = [...town.doors.map((d) => ({ ...d, ...(tours.updates[d.id] ?? {}) })), ...tours.doors];
  const todo = doors
    .filter((d) => d.bookingMethod === "unknown" && d.website && d.status === "unclaimed" && !saved.doors[d.id])
    .slice(0, max);
  const unknown = doors.filter((d) => d.bookingMethod === "unknown");
  console.log(`${unknown.length} businesses do not say how they take bookings (${unknown.filter((d) => d.website).length} have a website). Asking ${todo.length} now.`);

  const { search, cleanUrls } = await import("@/keenable/client");
  const BATCH = 20;
  const batches: TownDoor[][] = [];
  for (let i = 0; i < todo.length; i += BATCH) batches.push(todo.slice(i, i + BATCH));

  async function askBatch(batch: TownDoor[], label: string) {
    const pages = new Map<string, string[]>();
    for (let i = 0; i < batch.length; i += 4) {
      await Promise.all(
        batch.slice(i, i + 4).map(async (d) => {
          const domain = hostOf(d.website!);
          const hits = await search("book reservation booking contact varaa varaus ajanvaraus pöytävaraus yhteystiedot", { site: domain, maxResults: 3 }).catch(() => []);
          pages.set(d.id, cleanUrls([...hits.map((h) => h.url), d.website!]).filter((u) => hostOf(u) === domain).slice(0, 3));
        }),
      );
    }
    const urls = cleanUrls([...pages.values()].flat());
    const { rows, queries } = await selectRows(questionSql(urls), `booking question ${label} (${urls.length} pages)`);
    saved.selectQueries = (saved.selectQueries ?? 0) + queries;
    for (const d of batch) {
      const at = new Date().toISOString();
      const domain = hostOf(d.website!);
      const mine = rows.filter((r) => {
        try {
          return r.url && hostOf(r.url) === domain;
        } catch {
          return false;
        }
      });
      let best: BookingAnswer | undefined;
      for (const r of mine) {
        const m = r.booking_method?.trim().toLowerCase();
        const ev = bestEvidence(r.booking_evidence);
        if (!m || !METHODS.has(m) || !ev) continue;
        const link = r.booking_link && /^https?:\/\//.test(r.booking_link) ? r.booking_link : undefined;
        const answer: BookingAnswer = { at, bookingMethod: m as BookingMethod, evidence: ev, sourceUrl: r.url!, ...(link ? { bookingUrl: link } : {}) };
        if (m === "online") {
          best = answer;
          break;
        }
        best ??= answer;
      }
      const a = best ?? { at, bookingMethod: "unknown" as const, note: mine.length === 0 ? "no page could be read" : "the pages do not say" };
      saved.doors[d.id] = a;
      console.log(`${a.bookingMethod.padEnd(7)} ${d.name} (${d.kind})${a.evidence ? `: "${a.evidence.slice(0, 90)}"` : ` [${a.note}]`}`);
    }
    writeFileSync(STORE, JSON.stringify(saved, null, 1) + "\n");
  }

  let next = 0;
  async function worker() {
    while (next < batches.length && !stop) {
      const n = next++;
      try {
        await askBatch(batches[n], `batch ${n + 1}/${batches.length}`);
      } catch (e) {
        console.log(`FAIL    batch ${n + 1}: ${(e as Error).message.slice(0, 160)}`);
      }
    }
  }
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  writeFileSync(STORE, JSON.stringify(saved, null, 1) + "\n");

  const all = Object.values(saved.doors);
  const n = (m: string) => all.filter((a) => a.bookingMethod === m).length;
  console.log(`\nasked so far: ${all.length}. Now known: phone ${n("phone")}, email ${n("email")}, form ${n("form")}, online ${n("online")}. Still not stated: ${n("unknown")}.`);
  const c = saved.credits;
  console.log(`Keenable used by this pass: ${saved.selectQueries ?? 0} SELECT queries, ${c.searches} searches + ${c.pages} pages = ${c.searches + c.pages} credits ($${((c.searches + c.pages) * 0.004).toFixed(2)})`);
  if (stop) console.error(`STOPPED: ${stop}`);
}

if (process.argv[1]?.endsWith("booking-pass.ts")) main().then(() => process.exit(stop ? 1 : 0));
