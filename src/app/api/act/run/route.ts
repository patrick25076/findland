import { timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import { z } from "zod";
import { driveToTheStop, finish } from "@/act/drive";
import { targetFor } from "@/act/recipes";
import { siteVerdict } from "@/act/rules";
import { getMeta, saveMeta } from "@/act/run";
import { doorById } from "@/act/tool";
import { sharedLimitStore } from "@/availability/limits";
import { sharedStore } from "@/store/shared";

// The first half of a booking run takes 15 to 240 seconds, so book_for_me only starts it here and answers at once.
export const maxDuration = 300;

const Input = z.object({
  id: z.string().max(40),
  kick: z.string().min(16).max(64),
  guest: z.object({ name: z.string().min(2).max(80), email: z.string().max(120).optional(), phone: z.string().max(40).optional(), hotel: z.string().max(120).optional(), notes: z.string().max(300).optional() }),
});

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const dateWords = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

// Only book_for_me can start a run: it made the run and its secret a moment ago, after the team pass, the
// approved list and the limits were checked. A run starts once. The guest's details are used and not kept.
export async function POST(req: Request) {
  const parsed = Input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Not a start of a booking run" }, { status: 400 });
  const { id, kick, guest } = parsed.data;
  const meta = await getMeta(id);
  if (!meta || !same(meta.kick, kick) || meta.started || meta.ended) return Response.json({ error: "No run waits to be started with this id" }, { status: 404 });
  if (!(await sharedLimitStore().claim(`act:kicked:${id}`, 86400).catch(() => false))) return Response.json({ id, started: false }, { status: 202 });

  const door = await doorById(sharedStore, meta.doorId);
  const target = door ? targetFor(door, { offer: meta.tour, date: meta.date, time: meta.time, people: meta.people }) : null;
  // The approved list is read again here, at the moment the browser would start.
  if (!target || !siteVerdict(target.url).ok) {
    const failed = { ...meta, failedToStart: "The booking page is not on the approved list any more. Nothing was sent." };
    await saveMeta(failed);
    await finish(failed);
    return Response.json({ error: "Not allowed" }, { status: 403 });
  }

  after(async () => {
    try {
      await driveToTheStop(meta, target, guest, { date: meta.date, dateWords: dateWords(meta.date), time: meta.time ?? "", people: meta.people });
    } catch (e) {
      console.log(`[act] run ${id} error ${(e as Error).message.split("\n")[0].slice(0, 200)}`);
      const now = (await getMeta(id)) ?? meta;
      await saveMeta({ ...now, failedToStart: "The run stopped on our side before the last page. Nothing was sent." });
      await finish(now);
    }
  });
  return Response.json({ id, started: true }, { status: 202 });
}
