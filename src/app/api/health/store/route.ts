import { connection } from "next/server";
import { storeStatus } from "@/store/shared";

export async function GET() {
  await connection();
  return Response.json({ store: storeStatus() }, { headers: { "cache-control": "no-store" } });
}
