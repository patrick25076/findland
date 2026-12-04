// findland.app/guides: the list of published travel guides, in the site shell. Articles come from
// data/seo/articles (file mode, see src/seo/INTEGRATION.md).
import { getPublishedArticles } from "@/seo/articles";
import { guidesIndex } from "@/seo/guides-html";

export async function GET() {
  return guidesIndex(await getPublishedArticles());
}
