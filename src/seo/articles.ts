import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { cacheLife, cacheTag } from "next/cache";
import { articleSchema, isPublishedAt, type PublishedArticle } from "./article-schema";
import { fetchCmsArticles, GUIDE_CACHE_TAG, readCmsConfiguration } from "./cms-source.mjs";

export const SITE_URL = "https://findland.app";
export function guideUrl(slug: string): string { return SITE_URL + "/guides/" + slug; }

export async function getPublishedArticles(): Promise<PublishedArticle[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(GUIDE_CACHE_TAG);
  const cms = readCmsConfiguration();
  const entries: { raw: unknown; filename?: string }[] = [];
  if (cms) {
    for (const raw of await fetchCmsArticles(cms)) entries.push({ raw });
  } else {
    const directory = path.join(process.cwd(), "data", "seo", "articles");
    let files;
    try { files = await readdir(directory, { withFileTypes: true }); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    }
    for (const file of files.filter(entry => entry.isFile() && entry.name.endsWith(".json")).sort((a, b) => a.name.localeCompare(b.name))) {
      entries.push({ raw: JSON.parse(await readFile(path.join(directory, file.name), "utf8")), filename: file.name });
    }
  }
  const now = Date.now();
  const slugs = new Set<string>();
  const articles: PublishedArticle[] = [];
  for (const entry of entries) {
    const article = articleSchema.parse(entry.raw);
    if (!isPublishedAt(article, now)) continue;
    if ((entry.filename && entry.filename !== article.slug + ".json") || slugs.has(article.slug)) throw new Error("FindLand guide slug validation failed");
    slugs.add(article.slug);
    articles.push(article);
  }
  return articles.sort((a, b) => Date.parse(b.publishAt) - Date.parse(a.publishAt));
}
export async function getPublishedArticle(slug: string): Promise<PublishedArticle | undefined> {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return undefined;
  return (await getPublishedArticles()).find(article => article.slug === slug);
}
export function formatGuideDate(timestamp: string): string {
  return new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: "Europe/Helsinki" }).format(new Date(timestamp));
}
export function articleJsonLd(article: PublishedArticle) {
  return { "@context": "https://schema.org", "@type": "Article",
    headline: article.title, description: article.description, url: guideUrl(article.slug),
    mainEntityOfPage: { "@type": "WebPage", "@id": guideUrl(article.slug) },
    datePublished: article.publishAt, dateModified: article.updatedAt,
    author: { "@type": "Organization", name: "FindLand", url: SITE_URL },
    publisher: { "@type": "Organization", name: "FindLand", url: SITE_URL },
    citation: article.sources.map(source => source.url) };
}
export function serializeJsonLd(value: unknown): string { return JSON.stringify(value).replace(/</g, "\\u003c"); }
