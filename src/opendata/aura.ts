import { z } from "zod";
import { sharedStore } from "@/store/shared";

// Town numbers from Aura (https://aura.futuai.fi/mcp, code MIT, https://github.com/trotor/aura), the open MCP
// server for Finnish public data. Plain JSON-RPC, no key, no session. Each number keeps the source and licence
// Aura returns with it. Kept in the shared store for a day.

const AURA_URL = "https://aura.futuai.fi/mcp";
const KEEP_SECONDS = 86_400;
const DOWN_SECONDS = 120;
const TIMEOUT_MS = 8000;

export const TownNumberSchema = z.object({
  about: z.enum(["residents", "registered_companies", "hotel_nights", "hotel_nights_abroad", "share_from_abroad"]),
  label: z.string(),
  value: z.number(),
  unit: z.string(),
  period: z.string(),
  preliminary: z.boolean().optional(),
  source: z.string(),
  sourceUrl: z.url(),
  licence: z.string(),
  readAt: z.iso.datetime({ offset: true }),
});
export type TownNumber = z.infer<typeof TownNumberSchema>;

export const AuraTownSchema = z.object({
  town: z.string(),
  via: z.literal("Aura MCP, https://aura.futuai.fi/mcp"),
  fetchedAt: z.iso.datetime({ offset: true }),
  sample: z.boolean().optional(),
  numbers: z.array(TownNumberSchema),
});
export type AuraTown = z.infer<typeof AuraTownSchema>;

async function callTool(name: string, args: Record<string, unknown>): Promise<Record<string, unknown>> {
  const started = Date.now();
  try {
    const res = await fetch(AURA_URL, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    const line = text.split("\n").find((l) => l.startsWith("data:"));
    const body = JSON.parse(line ? line.slice(5) : text) as { result?: { structuredContent?: unknown; isError?: boolean }; error?: { message?: string } };
    if (body.error || body.result?.isError || !body.result?.structuredContent) throw new Error(body.error?.message ?? "no structuredContent");
    console.log(`aura ${name} ${Date.now() - started}ms ok`);
    return body.result.structuredContent as Record<string, unknown>;
  } catch (e) {
    console.log(`aura ${name} ${Date.now() - started}ms error ${(e as Error).message}`);
    throw e;
  }
}

const KeyFigure = z.object({
  indicator: z.string(),
  value: z.number(),
  period: z.string(),
  source: z.string(),
  source_url: z.url(),
  license: z.string(),
});
const Snapshot = z.object({ key_figures: z.array(z.unknown()) });

async function residents(town: string, readAt: string): Promise<TownNumber> {
  const s = Snapshot.parse(await callTool("area_snapshot", { region: town }));
  const k = s.key_figures.map((x) => KeyFigure.safeParse(x)).find((p) => p.success && p.data.indicator === "vakiluku");
  if (!k?.success) throw new Error("area_snapshot: no vakiluku");
  return {
    about: "residents",
    label: "Residents",
    value: k.data.value,
    unit: "people",
    period: `31 Dec ${k.data.period}`,
    source: k.data.source,
    sourceUrl: k.data.source_url,
    licence: k.data.license,
    readAt,
  };
}

const Facts = z.object({
  facts: z.array(z.object({ period: z.string(), value: z.number(), status: z.string().optional() })).min(1),
  provenance: z.object({ source: z.string(), source_url: z.url(), license: z.string() }),
});

async function companies(town: string, readAt: string): Promise<TownNumber> {
  const f = Facts.parse(await callTool("get_facts", { indicator: "yritykset_rekisterissa", areas: [town] }));
  const last = f.facts[f.facts.length - 1];
  return {
    about: "registered_companies",
    label: "Registered companies",
    value: last.value,
    unit: "companies",
    period: last.period,
    source: f.provenance.source,
    sourceUrl: f.provenance.source_url,
    licence: f.provenance.license,
    readAt,
  };
}

const Px = z.object({
  rows: z.array(z.object({ Tiedot: z.string(), Kuukausi: z.string(), value: z.number() })),
  codes: z.object({ Tiedot: z.record(z.string(), z.string()) }),
  provenance: z.object({ source: z.string(), source_url: z.url(), license: z.string() }),
});

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

async function hotelNights(town: string, readAt: string): Promise<TownNumber[]> {
  const p = Px.parse(
    await callTool("query_source", {
      dataset_id: "statfin-11lm.px",
      filters: { kunta_86_20190101: [town], contentscode: ["yopyneet", "yopyneet_ul"], timeperiod_m: ["uusin"] },
    }),
  );
  const code = (label: string) => p.codes.Tiedot[label];
  const all = p.rows.find((r) => code(r.Tiedot) === "yopyneet");
  const abroad = p.rows.find((r) => code(r.Tiedot) === "yopyneet_ul");
  if (!all || !abroad || all.value <= 0) throw new Error("statfin-11lm: rows missing");
  const m = all.Kuukausi.match(/^(\d{4})M(\d{2})(\*)?$/);
  const period = m ? `${MONTHS[Number(m[2]) - 1]} ${m[1]}` : all.Kuukausi;
  const base = { period, preliminary: Boolean(m?.[3]), source: p.provenance.source, sourceUrl: p.provenance.source_url, licence: p.provenance.license, readAt };
  return [
    { ...base, about: "hotel_nights", label: "Hotel nights", value: all.value, unit: "nights" },
    { ...base, about: "hotel_nights_abroad", label: "Hotel nights by guests from abroad", value: abroad.value, unit: "nights" },
    {
      ...base,
      about: "share_from_abroad",
      label: "Share of hotel nights from abroad",
      value: Math.round((abroad.value / all.value) * 1000) / 10,
      unit: "%",
    },
  ];
}

// Fixed numbers for work without a network (AURA_FAKE=1), as Aura returned them on 3 Dec 2026.
function sample(town: string): AuraTown {
  const readAt = "2026-12-03T12:51:48Z";
  const stat = { source: "Tilastokeskus", licence: "CC BY 4.0", readAt };
  const hotel = { ...stat, sourceUrl: "https://statfin.stat.fi/PxWeb/api/v1/fi/StatFin/matk/11lm.px", period: "Oct 2026", preliminary: true, licence: "Creative Commons Attribution 4.0" };
  return {
    town,
    via: "Aura MCP, https://aura.futuai.fi/mcp",
    fetchedAt: readAt,
    sample: true,
    numbers: [
      { ...stat, about: "residents", label: "Residents", value: 66191, unit: "people", period: "31 Dec 2025", sourceUrl: "https://statfin.stat.fi/PxWeb/api/v1/fi/StatFin/vaerak/11ra.px" },
      { about: "registered_companies", label: "Registered companies", value: 3663, unit: "companies", period: "2026-09-27", source: "Patentti- ja rekisterihallitus, rajapinta PRH", sourceUrl: "https://avoindata.prh.fi/opendata-ytj-api/v3/all_companies", licence: "CC BY 4.0", readAt },
      { ...hotel, about: "hotel_nights", label: "Hotel nights", value: 54872, unit: "nights" },
      { ...hotel, about: "hotel_nights_abroad", label: "Hotel nights by guests from abroad", value: 32312, unit: "nights" },
      { ...hotel, about: "share_from_abroad", label: "Share of hotel nights from abroad", value: 58.9, unit: "%" },
    ],
  };
}

async function fetchTown(town: string): Promise<AuraTown> {
  const readAt = new Date().toISOString();
  const got = await Promise.allSettled([residents(town, readAt), companies(town, readAt), hotelNights(town, readAt)]);
  const numbers = got.flatMap((g) => (g.status === "fulfilled" ? [g.value].flat() : []));
  if (numbers.length === 0) throw new Error("aura: every call failed");
  return AuraTownSchema.parse({ town, via: "Aura MCP, https://aura.futuai.fi/mcp", fetchedAt: readAt, numbers });
}

// Read from the shared store; on a miss ask Aura and keep the answer a day. Only a full answer is kept a day,
// a partial one an hour. Aura down: null, and no new try for two minutes.
export async function auraTownFacts(town = "Rovaniemi"): Promise<AuraTown | null> {
  if (process.env.AURA_FAKE === "1") return sample(town);
  const key = `aura:town:${town.toLowerCase()}`;
  try {
    const hit = await sharedStore.getCached(key);
    if (hit) {
      const p = AuraTownSchema.safeParse(JSON.parse(hit));
      if (p.success) return p.data;
    }
    if (await sharedStore.getCached(`${key}:down`)) return null;
  } catch (e) {
    console.log(`aura cache read error ${(e as Error).message}`);
  }
  try {
    const fresh = await fetchTown(town);
    const seconds = fresh.numbers.length >= 5 ? KEEP_SECONDS : 3600;
    await sharedStore.setCached(key, JSON.stringify(fresh), seconds).catch(() => {});
    return fresh;
  } catch {
    await sharedStore.setCached(`${key}:down`, "1", DOWN_SECONDS).catch(() => {});
    return null;
  }
}

const fmt = (n: number) => n.toLocaleString("en-US");

// "Rovaniemi: 66,191 residents, 3,663 registered companies, 54,872 hotel nights in Oct 2026 (59 % from abroad)."
export function townLine(t: AuraTown): string {
  const by = Object.fromEntries(t.numbers.map((n) => [n.about, n])) as Partial<Record<TownNumber["about"], TownNumber>>;
  const parts: string[] = [];
  if (by.residents) parts.push(`${fmt(by.residents.value)} residents`);
  if (by.registered_companies) parts.push(`${fmt(by.registered_companies.value)} registered companies`);
  if (by.hotel_nights) {
    const notes = [by.share_from_abroad ? `${Math.round(by.share_from_abroad.value)} % from abroad` : "", by.hotel_nights.preliminary ? "preliminary" : ""].filter(Boolean);
    parts.push(`${fmt(by.hotel_nights.value)} hotel nights in ${by.hotel_nights.period}${notes.length ? ` (${notes.join(", ")})` : ""}`);
  }
  return `${t.town}: ${parts.join(", ")}.`;
}
