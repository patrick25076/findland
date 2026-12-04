// The scheduled job that reads tour calendars ahead of time for plan_weekend (see src/atlas/board.ts).
// Only a caller with CRON_SECRET may run it (Vercel's cron sends it by itself). With no secret set it is
// closed in production and open on a developer's machine. It only reads, one run at a time, under the
// daily caps, so running it more often reads nothing more.
import { createHash, timingSafeEqual } from "node:crypto";
import { refreshBoard } from "@/atlas/board";
import { finnish } from "@/atlas/net";
import { boardWanted } from "@/atlas/plan";

export const maxDuration = 60;

const sha = (s: string) => createHash("sha256").update(s).digest();

function allowed(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return process.env.NODE_ENV !== "production";
  return timingSafeEqual(sha(request.headers.get("authorization") ?? ""), sha(`Bearer ${secret}`));
}

export async function GET(request: Request) {
  if (!allowed(request)) return Response.json({ error: "not allowed" }, { status: 401, headers: { "cache-control": "no-store" } });
  const out = await refreshBoard(boardWanted(finnish(Date.now()).date), { budgetMs: 50_000 });
  return Response.json(out, { headers: { "cache-control": "no-store" } });
}
