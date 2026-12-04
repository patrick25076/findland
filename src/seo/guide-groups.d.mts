import type { PublishedArticle } from "./article-schema";
export type GuideCategoryKey = "flights" | "trains" | "stays" | "budget" | "experiences" | "restaurants";
export const GUIDE_CATEGORIES: { key: GuideCategoryKey; label: string; description: string; pattern: RegExp }[];
export function guideCategory(article: Pick<PublishedArticle, "category" | "title">): GuideCategoryKey;
export function groupGuides(articles: PublishedArticle[]): { key: GuideCategoryKey; label: string; description: string; articles: PublishedArticle[] }[];
export function locationAnchor(city: string): string;
