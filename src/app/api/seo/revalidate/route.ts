import { revalidatePath, revalidateTag } from "next/cache";
import { GUIDE_CACHE_TAG } from "@/seo/cms-source.mjs";
import { revalidationAuthorization } from "@/seo/revalidation-auth.mjs";

export async function POST(request: Request) {
  const status = revalidationAuthorization(request.headers.get("authorization"), process.env.FINDLAND_REVALIDATE_SECRET);
  if (status !== 200) return Response.json({ error: status === 503 ? "Revalidation is not configured" : "Unauthorized" }, { status });
  revalidateTag(GUIDE_CACHE_TAG, "max");
  revalidatePath("/guides");
  revalidatePath("/sitemap.xml");
  return Response.json({ revalidated: true });
}
