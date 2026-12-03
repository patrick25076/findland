import { storeStatus } from "@/store/shared";

export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ store: storeStatus() });
}
