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

test("ChatGPT or Claude calling directly is counted as a call, never as a caller by its server address", () => {
  const direct = (agent: string) => whoCalls(new Headers({ "user-agent": agent, "x-real-ip": "203.0.113.7" })).who;
  assert.equal(direct("Claude-User"), null);
  assert.equal(direct("openai-mcp/1.0"), null);
  assert.equal(direct("Mistral Le Chat"), "203.0.113.7"); // other clients are counted apart, by address
  const marked = whoCalls(new Headers({ "user-agent": "findland-mcp/1.0", "x-findland-client": "ChatGPT", "x-findland-caller": "abc123" }));
  assert.equal(marked.who, "mark:abc123"); // a person's mark from the connector still counts
});
