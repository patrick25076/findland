// findland.app/guides/<slug>: one guide with its sources. An unpublished or unknown slug answers a real 404.
import { getPublishedArticles } from "@/seo/articles";
import { guideArticle, guideNotFound } from "@/seo/guides-html";

export async function GET(_req: Request, ctx: RouteContext<"/guides/[slug]">) {
  const { slug } = await ctx.params;
  const all = await getPublishedArticles();
  const article = all.find((a) => a.slug === slug);
  return article ? guideArticle(article, all) : guideNotFound();
}
