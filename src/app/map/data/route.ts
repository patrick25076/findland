// The live map's numbers and dots, read by /map every few seconds. Same source as /live: town file plus store.
import { connection } from "next/server";
import { townCount } from "@/landing/town-count";

export async function GET() {
  await connection();
  const { town, total, bookable, dots } = await townCount();
  return Response.json({ town, total, bookable, dots }, { headers: { "cache-control": "no-store" } });
}
