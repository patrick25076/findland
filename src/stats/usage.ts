// Use of the connector, as counts only: calls per tool per day and per hour, calls per assistant, and an
// estimate of how many different callers there were (a HyperLogLog, which keeps no list of who called).
// No question, no name and no network address is stored. Our own checks are left out.
import { createHash, randomBytes } from "node:crypto";
import { Redis } from "@upstash/redis";
import { redisEnv } from "@/store/redis-client";

export type ClientName = "ChatGPT" | "Claude" | "other";

export type Usage = {
  day: string;
  callers: number;
  calls: number;
  byTool: Record<string, number>;
  byHour: Record<string, number>;
  byToolAndHour: Record<string, number>;
  byClient: Record<ClientName, number>;
  // Calls that came with no mark of who was calling: counted as calls, never as callers.
  unmarked: number;
  shared: boolean;
  readAt: string;
  // What the first counter of the day held before test clients were split out (the older store key, read as it is).
  before: { ChatGPT: number; Claude: number; other: number; callers: number } | null;
};

// usage2: counted again from the day scripts and test tools were split from assistants (4 December). The older
// "findland:usage:" counters mixed our own test scripts into the tool and caller figures, so they are not read.
const P = "findland:usage2:";
const LEGACY = "findland:usage:";
const KEEP_SECONDS = 40 * 24 * 3600;
const SALT_SECONDS = 2 * 24 * 3600;
const TIMEOUT_MS = 3000;
const TOOL = /^[a-z][a-z0-9_]{0,39}$/;

// Day and hour in Finnish time, since the numbers are read by people in Finland.
export function dayAndHour(at = new Date()): { day: string; hour: string } {
  const p = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Helsinki",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at);
  const get = (t: string) => p.find((x) => x.type === t)?.value ?? "";
  return { day: `${get("year")}-${get("month")}-${get("day")}`, hour: get("hour") };
}

export function clientNameOf(label: string | null | undefined): ClientName {
  const l = (label ?? "").toLowerCase();
  if (/openai|chatgpt/.test(l)) return "ChatGPT";
  if (/claude|anthropic/.test(l)) return "Claude";
  return "other";
}

type Counts = {
  add(day: string, fields: string[], callerHash: string | null): Promise<void>;
  read(day: string, prefix?: string): Promise<{ fields: Record<string, number>; callers: number }>;
  salt(day: string): Promise<string>;
  shared: boolean;
};

function upstashCounts(env: { url: string; token: string }): Counts {
  const r = new Redis({ url: env.url, token: env.token, automaticDeserialization: false, signal: () => AbortSignal.timeout(TIMEOUT_MS) });
  return {
    shared: true,
    async add(day, fields, callerHash) {
      const p = r.pipeline();
      for (const f of fields) p.hincrby(`${P}${day}`, f, 1);
      p.expire(`${P}${day}`, KEEP_SECONDS);
      if (callerHash) {
        p.pfadd(`${P}${day}:callers`, callerHash);
        p.expire(`${P}${day}:callers`, KEEP_SECONDS);
      }
      await p.exec();
    },
    async read(day, prefix = P) {
      const [h, n] = await r.pipeline().hgetall(`${prefix}${day}`).pfcount(`${prefix}${day}:callers`).exec<[Record<string, string> | string[] | null, number]>();
      // Inside a pipeline the hash comes back as a flat list: field, count, field, count.
      const pairs = Array.isArray(h) ? h.flatMap((k, i) => (i % 2 === 0 ? [[k, h[i + 1]] as [string, string]] : [])) : Object.entries(h ?? {});
      const fields: Record<string, number> = {};
      for (const [k, v] of pairs) fields[k] = Number(v) || 0;
      return { fields, callers: Number(n) || 0 };
    },
    // One random secret per day, shared by every instance and gone after two days: after that nobody,
    // us included, can work out again which caller a mark came from.
    async salt(day) {
      const key = `${P}${day}:salt`;
      await r.set(key, randomBytes(16).toString("hex"), { nx: true, ex: SALT_SECONDS });
      return (await r.get<string>(key)) ?? "";
    },
  };
}

function memoryCounts(): Counts {
  const fields = new Map<string, Record<string, number>>();
  const callers = new Map<string, Set<string>>();
  const salts = new Map<string, string>();
  return {
    shared: false,
    async add(day, fs, callerHash) {
      const f = fields.get(day) ?? {};
      for (const k of fs) f[k] = (f[k] ?? 0) + 1;
      fields.set(day, f);
      if (callerHash) callers.set(day, (callers.get(day) ?? new Set()).add(callerHash));
    },
    async read(day) {
      return { fields: { ...(fields.get(day) ?? {}) }, callers: callers.get(day)?.size ?? 0 };
    },
    async salt(day) {
      if (!salts.has(day)) salts.set(day, randomBytes(16).toString("hex"));
      return salts.get(day)!;
    },
  };
}

const g = globalThis as typeof globalThis & { __findlandUsage?: Counts; __findlandUsageSalt?: { day: string; salt: string } };
function counts(): Counts {
  if (!g.__findlandUsage) {
    const env = redisEnv();
    g.__findlandUsage = env ? upstashCounts(env) : memoryCounts();
  }
  return g.__findlandUsage;
}

// A one-way mark of a caller for one day. `who` is a network address or a mark the connector sends;
// it is hashed here with the day's secret and never stored or logged.
export async function callerHash(who: string, clientName: ClientName, day = dayAndHour().day): Promise<string> {
  if (g.__findlandUsageSalt?.day !== day) g.__findlandUsageSalt = { day, salt: await counts().salt(day) };
  return createHash("sha256").update(`${g.__findlandUsageSalt.salt}|${who}|${clientName}`).digest("hex").slice(0, 32);
}

// Adds one call. Never throws: a counter that is down must not break a booking.
export async function recordCall(tool: string, callerHashOrNull: string | null, clientName: ClientName, onDay?: string): Promise<void> {
  const t0 = Date.now();
  const now = dayAndHour();
  const day = onDay ?? now.day;
  const hour = now.hour;
  const name = TOOL.test(tool) ? tool : "unknown";
  // Scripts and clients that are not ChatGPT or Claude are only counted apart: not in the tool, hour or caller figures.
  const assistant = clientName !== "other";
  const fields = assistant ? [`tool:${name}`, `hour:${hour}`, `toolhour:${name}:${hour}`, `client:${clientName}`] : [`client:${clientName}`];
  if (assistant && !callerHashOrNull) fields.push("unmarked");
  try {
    await counts().add(day, fields, assistant ? callerHashOrNull : null);
    console.log(`usage record ${name} ${Date.now() - t0}ms ok`);
  } catch (e) {
    console.log(`usage record ${name} ${Date.now() - t0}ms error ${(e as Error).message}`);
  }
}

export async function readUsage(day = dayAndHour().day): Promise<Usage> {
  const t0 = Date.now();
  const c = counts();
  const { fields, callers } = await c.read(day);
  const old = c.shared ? await c.read(day, LEGACY).catch(() => null) : null;
  console.log(`usage read ${day} ${Date.now() - t0}ms ok`);
  const u: Usage = {
    day,
    callers,
    calls: 0,
    byTool: {},
    byHour: {},
    byToolAndHour: {},
    byClient: { ChatGPT: 0, Claude: 0, other: 0 },
    unmarked: fields.unmarked ?? 0,
    shared: c.shared,
    readAt: new Date().toISOString(),
    before: old && Object.keys(old.fields).length ? { ChatGPT: old.fields["client:ChatGPT"] ?? 0, Claude: old.fields["client:Claude"] ?? 0, other: old.fields["client:other"] ?? 0, callers: old.callers } : null,
  };
  for (const [k, n] of Object.entries(fields)) {
    if (k.startsWith("tool:")) {
      u.byTool[k.slice(5)] = n;
      u.calls += n;
    } else if (k.startsWith("hour:")) u.byHour[k.slice(5)] = n;
    else if (k.startsWith("toolhour:")) u.byToolAndHour[k.slice(9)] = n;
    else if (k.startsWith("client:") && k.slice(7) in u.byClient) u.byClient[k.slice(7) as ClientName] = n;
  }
  return u;
}
