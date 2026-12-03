// The live map's numbers as JSON, for public/edition/map.js.
import { connection } from "next/server";
import { townReach } from "@/edition-site/reach";

export async function GET() {
  await connection();
  return Response.json(await townReach(), { headers: { "cache-control": "no-store" } });
}
