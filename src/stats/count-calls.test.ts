import assert from "node:assert/strict";
import { test } from "node:test";
import { whoCalls } from "@/stats/count-calls";
import { clientNameOf, recordCall, readUsage } from "@/stats/usage";

const from = (label: string) => whoCalls(new Headers({ "x-findland-client": label })).internal;

test("our own scripts and test tools are left out of /stats", () => {
  for (const l of ["check", "lap1-check", "final2-review", "findland", "findland-compare", "node", "curl/8.5", "python-httpx/0.27", "smoke-test", "e2e"]) assert.equal(from(l), true, l);
});

test("assistants and unknown real clients are counted", () => {
  for (const l of ["openai-mcp", "claude-ai", "Claude", "ChatGPT-User", "Mistral Le Chat", "findland-mcp/1.0"]) assert.equal(from(l), false, l);
  assert.equal(clientNameOf("openai-mcp"), "ChatGPT");
  assert.equal(clientNameOf("Mistral Le Chat"), "other");
});

test("other clients are counted apart, not in tools, hours or callers", async () => {
  const day = `test-${Date.now()}`;
  await recordCall("find_businesses", "caller-a", "ChatGPT", day);
  await recordCall("find_businesses", null, "other", day);
  await recordCall("get_business", "caller-b", "other", day);
  const u = await readUsage(day);
  assert.equal(u.calls, 1);
  assert.equal(u.callers, 1);
  assert.equal(u.byClient.other, 2);
  assert.equal(u.unmarked, 0);
});
