import { connection, type NextRequest } from "next/server";
import { compareOffers } from "@/compare/answer";
import { COMPARE_KINDS, COMPARE_TOWN, kindFor } from "@/compare/kinds";
import { readTable } from "@/compare/table-store";
import { getDoor } from "@/app/api/mcp/tools";

// The stored compare table for /live. ?kind= picks it. Without it, ?focus=<door id>&hint=<its name and offers>
// picks the kind that business sells. Answers { kind: null } when nothing fits.
export async function GET(req: NextRequest) {
  await connection();
  const q = req.nextUrl.searchParams;
  let kind = kindFor(q.get("kind"));
  const focus = q.get("focus");
  if (!kind && focus) {
    const tables = await Promise.all(COMPARE_KINDS.map((k) => readTable(COMPARE_TOWN, k.kind)));
    const at = tables.findIndex((t) => t?.rows.some((r) => r.doorId === focus));
    if (at >= 0) kind = COMPARE_KINDS[at];
  }
  kind ??= kindFor(q.get("hint"));
  if (!kind) return Response.json({ kind: null }, { headers: { "cache-control": "no-store" } });
  const answer = await compareOffers({ kind: kind.kind }, async (doorId) => {
    const d = await getDoor({ doorId });
    return "canBook" in d && d.canBook;
  });
  return Response.json("error" in answer ? { kind: null, error: answer.error } : answer, {
    headers: { "cache-control": "no-store" },
  });
}
