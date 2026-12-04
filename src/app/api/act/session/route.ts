import { z } from "zod";
import { actMachines } from "@/act/drive";
import { cardSaved, deleteCard, openCardPage } from "@/act/card";
import { SESSION_SITES, deleteSession, resumeSession, sessionView, startSession, stopSession } from "@/act/session";
import { stageRefusal } from "@/safety/stage-key";

// The signed in session of the owner: a visible Chrome on a boat machine that he signs in to by hand. Team only:
// every call needs the stage key. The address of the remote view lets whoever has it use that browser, so it
// is given only here, only with the key, and never in a tool answer. No password passes through us.
export const maxDuration = 120;

const HEADERS = { "cache-control": "no-store", "x-robots-tag": "noindex", "referrer-policy": "no-referrer" };
const Body = z.object({ action: z.enum(["start", "open", "stop", "delete", "card", "card-delete"]), site: z.string().max(40).optional(), address: z.string().max(300).optional() });

export async function GET(req: Request) {
  const no = stageRefusal(req);
  if (no) return no;
  const machines = actMachines();
  const live = new URL(req.url).searchParams.get("live") === "1";
  const session = await sessionView(machines, undefined, live);
  // Only yes or no: is a card file on the machine. Never anything about the card.
  const card = session.state === "running" ? await cardSaved(machines) : null;
  return Response.json({ session, card, sites: SESSION_SITES.map(({ key, name, note }) => ({ key, name, note })) }, { headers: HEADERS });
}

export async function POST(req: Request) {
  const no = stageRefusal(req);
  if (no) return no;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Send { action: start | open | stop | delete }" }, { status: 400, headers: HEADERS });
  const machines = actMachines();
  const { action, site, address } = parsed.data;
  try {
    if (action === "card" || action === "card-delete") {
      if (action === "card") await openCardPage(machines);
      else await deleteCard(machines);
      console.log(`[act] session ${action} ok`);
      return Response.json({ card: await cardSaved(machines) }, { headers: HEADERS });
    }
    const session = action === "start" ? await startSession(machines, site ?? "", undefined, address) : action === "open" ? await resumeSession(machines) : action === "stop" ? await stopSession(machines) : await deleteSession(machines);
    console.log(`[act] session ${action} ok`);
    return Response.json({ session }, { headers: HEADERS });
  } catch (e) {
    console.log(`[act] session ${action} error ${(e as Error).message.split("\n")[0].slice(0, 160)}`);
    return Response.json({ error: (e as Error).message.split("\n")[0].slice(0, 200) }, { status: 409, headers: HEADERS });
  }
}
