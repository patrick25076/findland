import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { stageRefusal } from "@/safety/stage-key";
import { buildTown } from "@/town/build-town";
import { SMALL_TOWN_KINDS } from "@/town/kinds";
import { TownSchema, type TownEvent } from "@/town/town";

export const maxDuration = 300;

const Input = z.object({
  town: z.string().trim().min(2).max(60).regex(/^[\p{L} -]+$/u),
  maxDoors: z.number().int().min(1).max(20).default(8),
});

/** No Keenable key (or no network): replay the stored town, so the screen still fills dot by dot. */
async function* replay(town: string, maxDoors: number): AsyncGenerator<TownEvent> {
  const file = path.join(process.cwd(), "data", "towns", `${town.toLowerCase()}.json`);
  let raw: string;
  try {
    raw = await readFile(file, "utf8");
  } catch {
    yield { type: "error", message: `No Keenable key and no stored copy of ${town}` };
    return;
  }
  const t = TownSchema.parse(JSON.parse(raw));
  const doors = t.doors.slice(0, maxDoors);
  yield { type: "start", town: t.town, centre: t.centre, sites: doors.length };
  for (const d of doors) {
    await new Promise((r) => setTimeout(r, 400));
    yield { type: "door", id: d.id, name: d.name, kind: d.kind, lat: d.lat, lng: d.lng, bookingMethod: d.bookingMethod, door: d };
  }
  yield { type: "done", town: t.town, doors: doors.length, seconds: 0 };
}

// Streams one JSON object per line: start, door (one per business), skip, done or error.
export async function POST(req: Request) {
  const refused = stageRefusal(req);
  if (refused) return refused;
  const parsed = Input.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ error: "Send { town: string, maxDoors?: 1-20 }" }, { status: 400 });
  const { town, maxDoors } = parsed.data;

  const events = process.env.KEENABLE_API_KEY
    ? buildTown({ town, kinds: SMALL_TOWN_KINDS, perKind: Math.ceil(maxDoors / SMALL_TOWN_KINDS.length), maxDoors })
    : replay(town, maxDoors);

  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const e of events) controller.enqueue(enc.encode(JSON.stringify(e) + "\n"));
      } catch (err) {
        controller.enqueue(enc.encode(JSON.stringify({ type: "error", message: (err as Error).message }) + "\n"));
      }
      controller.close();
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}
