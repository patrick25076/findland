// Loaded first by act-rules.test.ts: no shared store, no boat, no CREEM, no model, so the test touches nothing outside.
for (const k of ["KV_REST_API_URL", "KV_REST_API_TOKEN", "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN", "USE_REAL_STORE", "BOAT_API_KEY", "CREEM_TEST_API_KEY", "ANTHROPIC_API_KEY", "ACT_ALLOWED_SITES", "ACT_RUNS_PER_DAY"]) {
  delete process.env[k];
}
process.env.APP_URL = "https://findland.app";

export const TEAM_PASS = "team-pass-for-tests-1";
export const ENV = { TEAM_PASSES: TEAM_PASS };
