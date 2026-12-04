import { z } from "zod";

const text = z.string().trim().min(1);
const timestamp = z.string().datetime({ offset: true });
const httpsUrl = z.string().url().refine(value => {
  try { return new URL(value).protocol === "https:"; } catch { return false; }
});
const sourceIds = z.array(text).min(1);
export const articleSchema = z.object({
  schemaVersion: z.literal(1), id: text,
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  title: text, description: text, city: text, country: text, category: text,
  status: z.enum(["ready", "published"]),
  createdAt: timestamp, updatedAt: timestamp, researchedAt: timestamp,
  publishAt: timestamp.nullable(), intro: text, selectionCriteria: text,
  sections: z.array(z.object({
    heading: text,
    paragraphs: z.array(z.object({ text, sourceIds })).min(1),
  })).min(2),
  businesses: z.array(z.object({
    name: text, website: httpsUrl, summary: text, sourceIds,
    bookingMethod: z.enum(["phone", "email", "form", "online", "unknown"]).optional(),
    phone: text.optional(), email: text.optional(),
  })),
  sources: z.array(z.object({ id: text, url: httpsUrl, title: text, checkedAt: timestamp })).min(2),
}).superRefine((article, ctx) => {
  const ids = new Set(article.sources.map(source => source.id));
  const urls = new Set(article.sources.map(source => source.url));
  if (ids.size !== article.sources.length || urls.size !== article.sources.length) ctx.addIssue({ code: "custom", message: "Duplicate guide source" });
  if (article.status === "published" && !article.publishAt) ctx.addIssue({ code: "custom", message: "Published guide requires publishAt" });
  const cited = [...article.businesses, ...article.sections.flatMap(section => section.paragraphs)];
  if (cited.some(item => item.sourceIds.some(id => !ids.has(id)))) ctx.addIssue({ code: "custom", message: "Unknown source citation" });
});
export type GuideArticle = z.infer<typeof articleSchema>;
export type PublishedArticle = GuideArticle & { status: "published"; publishAt: string };
export function isPublishedAt(article: GuideArticle, now: number): article is PublishedArticle {
  return article.status === "published" && article.publishAt !== null && Date.parse(article.publishAt) <= now;
}
