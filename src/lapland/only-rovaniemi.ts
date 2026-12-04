// Tools that hold Rovaniemi data only. When the question is about another Lapland town they say so,
// instead of answering with Rovaniemi data. Inputs with no town, and Rovaniemi inputs, pass through.
import { isRovaniemi, laplandTown, laplandTownInText, ROVANIEMI_ONLY } from "@/lapland/towns";
import { lapDoorById } from "@/lapland/files";

export type NotCovered = { covered: false; note: string; notice: string; town: string };

const NAME_FIELDS = ["town", "place", "city", "near"] as const;
const ID_FIELDS = ["doorId", "businessId"] as const;
const TEXT_FIELDS = ["query", "question", "need", "business", "kind"] as const;

/** doorTown: optional lookup of the town of a stored door by id. */
export async function onlyRovaniemi(input: unknown, doorTown?: (id: string) => Promise<string | undefined>): Promise<NotCovered | null> {
  if (!input || typeof input !== "object") return null;
  const o = input as Record<string, unknown>;
  const str = (k: string) => (typeof o[k] === "string" ? (o[k] as string) : undefined);
  const refuse = (name: string): NotCovered => ({ covered: false, note: ROVANIEMI_ONLY, notice: ROVANIEMI_ONLY, town: name });

  for (const k of NAME_FIELDS) {
    const v = str(k);
    if (!v || isRovaniemi(v)) continue;
    const t = laplandTown(v) ?? laplandTownInText(v);
    if (t) return refuse(t.name);
  }
  for (const k of ID_FIELDS) {
    const id = str(k);
    if (!id) continue;
    const fromFile = lapDoorById(id);
    if (fromFile) return refuse(laplandTown(fromFile.town)?.name ?? fromFile.town);
    const stored = doorTown ? await doorTown(id).catch(() => undefined) : undefined;
    const t = laplandTown(stored);
    if (t) return refuse(t.name);
  }
  const texts = [...TEXT_FIELDS.map(str), ...(Array.isArray(o.interests) ? (o.interests as unknown[]).map((x) => (typeof x === "string" ? x : undefined)) : [])];
  for (const v of texts) {
    if (!v || isRovaniemi(v)) continue;
    const t = laplandTownInText(v);
    if (t) return refuse(t.name);
  }
  return null;
}

/** Wraps a tool: answers "Rovaniemi only" for another Lapland town, otherwise runs the tool unchanged. */
export function rovaniemiOnly<I>(fn: (input: I) => Promise<object>, doorTown?: (id: string) => Promise<string | undefined>) {
  return async (input: I): Promise<object> => (await onlyRovaniemi(input, doorTown)) ?? fn(input);
}
