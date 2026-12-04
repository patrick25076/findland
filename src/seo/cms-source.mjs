export const GUIDE_CACHE_TAG = "findland-guides";
export const SANITY_API_VERSION = "2026-09-12";
export const GUIDE_QUERY = '*[_type == "findlandGuide" && siteId == "findland"][0...10000].article';

export function readCmsConfiguration(env = process.env) {
  const projectId = env.FINDLAND_SANITY_PROJECT_ID?.trim();
  const dataset = env.FINDLAND_SANITY_DATASET?.trim();
  if (!projectId && !dataset) return null;
  if (!projectId || !dataset) throw new Error("FindLand guide source requires both project and dataset");
  if (!/^[a-z0-9-]{1,63}$/.test(projectId) || !/^[a-z0-9_][a-z0-9_-]{0,63}$/.test(dataset)) throw new Error("Invalid FindLand guide source configuration");
  if (projectId === "4n7bei1t" && dataset === "production") throw new Error("Sixminute production is not an allowed FindLand guide source");
  return { projectId, dataset, token: env.FINDLAND_SANITY_READ_TOKEN || undefined };
}
export function getCmsQueryUrl(config) {
  const url = new URL("https://" + config.projectId + ".api.sanity.io/v" + SANITY_API_VERSION + "/data/query/" + config.dataset);
  url.searchParams.set("query", GUIDE_QUERY);
  url.searchParams.set("perspective", "published");
  return url;
}
export async function fetchCmsArticles(config, { fetchImpl = fetch } = {}) {
  const response = await fetchImpl(getCmsQueryUrl(config), {
    headers: config.token ? { Authorization: "Bearer " + config.token } : {},
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error("FindLand guide source returned HTTP " + response.status);
  const body = await response.json();
  if (!body || !Array.isArray(body.result)) throw new Error("FindLand guide source returned invalid data");
  return body.result;
}
