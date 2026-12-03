import { connection } from "next/server";
import { servicesHealth } from "@/services";

export async function GET() {
  await connection();
  const services = servicesHealth();
  return Response.json(
    { ok: services.every((s) => s.ready), services },
    { headers: { "cache-control": "no-store" } },
  );
}
