import { z } from "zod";

const iso = z.iso.datetime({ offset: true });

// Every block carries where its numbers came from and when they were fetched.
const Sourced = z.object({
  source: z.string(),
  sourceUrl: z.url(),
  licence: z.string(),
  fetchedAt: iso,
  sample: z.boolean().optional(),
});

export const TrainSchema = z.object({
  train: z.string(),
  scheduled: iso,
  estimate: iso.optional(),
  actual: iso.optional(),
  lateMinutes: z.number().optional(),
  cancelled: z.boolean(),
});
export type Train = z.infer<typeof TrainSchema>;

export const TrainsSchema = Sourced.extend({ arrivals: z.array(TrainSchema) });
export type Trains = z.infer<typeof TrainsSchema>;

export const SkySchema = Sourced.extend({
  hours: z.array(z.object({ at: iso, cloud: z.number(), temp: z.number().optional() })),
});
export type Sky = z.infer<typeof SkySchema>;

export const KpSchema = Sourced.extend({
  steps: z.array(z.object({ at: iso, kp: z.number(), scale: z.string().optional() })),
});
export type Kp = z.infer<typeof KpSchema>;

export const RIndexSchema = Sourced.extend({
  station: z.string(),
  km: z.number(),
  measuredAt: iso,
  r: z.number(),
  lower: z.number(),
  upper: z.number(),
});
export type RIndex = z.infer<typeof RIndexSchema>;

export type SourceName = "trains" | "sky" | "kp" | "rindex";
export const SOURCE_NAMES: SourceName[] = ["trains", "sky", "kp", "rindex"];

export type TonightDoor = { id: string; name: string; kind?: string; bookable: boolean; website?: string };

export type Tonight = {
  town: string;
  now: string;
  window: { from: string; to: string };
  trains?: Trains & { next?: Train };
  sky?: Sky & { cloudMin: number; cloudMax: number; tempMin?: number; tempMax?: number; clearFrom?: string; verdict: "clear" | "partly" | "cloudy" };
  kp?: Kp & { max: number; maxAt: string; scale?: string; verdict: "active" | "fair" | "low" };
  rindex?: RIndex & { verdict: "likely" | "possible" | "unlikely" };
  aurora?: { line: string; good: boolean; rule: string };
  suggestion?: { line: string; trainArrives: string; from: string; nearStation: number; bookable: TonightDoor[]; rule: string };
  tours?: { line: string; doors: TonightDoor[] };
  left_out: { source: SourceName; why: "switched off" | "failed" }[];
};
