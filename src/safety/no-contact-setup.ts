// Loaded first by no-contact.test.ts: sets the worst case and puts a spy in place of the network.
// The worst case on purpose: everything real, everything set, nothing in demo mode.
for (const k of ["KV_REST_API_URL", "KV_REST_API_TOKEN", "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN", "USE_REAL_STORE"]) delete process.env[k];
Object.assign(process.env, {
  OUTREACH_MODE: "live",
  DEMO_ALL_CALLS: "off",
  USE_REAL_VOICE: "1",
  VOICE_ENGINE: "basic",
  VOICE_AGENT_URL: "https://voice.team.test",
  VOICE_PUBLIC_URL: "https://voice.team.test",
  VOICE_LIVE_URL: "https://talk.team.test",
  VOICE_BRIDGE_URL: "https://call.team.test",
  OWNER_TEST_PHONE: "+358401112222",
  RESEND_API_KEY: "re_test_not_a_real_key",
  OWNER_TEST_EMAIL: "team@team.test",
  BOAT_API_KEY: "boat_test_not_a_real_key",
  BROWSER_AGENT_URL: "https://browser.team.test",
  BROWSER_AGENT_TOKEN: "t",
  APP_URL: "https://findland.app",
});

type Sent = { url: string; body: string };
export const sent: Sent[] = [];
globalThis.fetch = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  sent.push({ url, body: typeof init?.body === "string" ? init.body : "" });
  return Response.json({ id: "spy", callId: "spy", jobId: "spy", status: "queued" });
}) as typeof fetch;
