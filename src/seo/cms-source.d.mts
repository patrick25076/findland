export const GUIDE_CACHE_TAG: "findland-guides";
export const SANITY_API_VERSION: "2026-09-12";
export const GUIDE_QUERY: string;
export type CmsConfiguration = { projectId: string; dataset: string; token?: string };
export function readCmsConfiguration(env?: Record<string, string | undefined>): CmsConfiguration | null;
export function getCmsQueryUrl(config: CmsConfiguration): URL;
export function fetchCmsArticles(config: CmsConfiguration, options?: { fetchImpl?: typeof fetch }): Promise<unknown[]>;
