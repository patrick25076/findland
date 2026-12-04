// Run: pnpm dlx tsx --test src/safety/safe-url.test.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { UnsafeUrlError, isPrivateAddress, safeFetch, urlProblem } from "./safe-url";

test("private, loopback, link local and metadata addresses are refused, in every spelling", () => {
  const bad = [
    "http://127.0.0.1/",
    "http://127.1/",
    "http://2130706433/",
    "http://0x7f000001/",
    "http://017700000001/",
    "http://0.0.0.0/",
    "http://10.0.0.5/",
    "http://172.16.0.1/",
    "http://172.31.255.255/",
    "http://192.168.1.1/",
    "http://169.254.169.254/latest/meta-data/",
    "http://100.64.0.1/",
    "http://[::1]/",
    "http://[::]/",
    "http://[::ffff:127.0.0.1]/",
    "http://[::ffff:a9fe:a9fe]/",
    "http://[fe80::1]/",
    "http://[fd00::1]/",
    "http://[64:ff9b::7f00:1]/",
    "http://224.0.0.1/",
  ];
  for (const u of bad) assert.match(urlProblem(u) ?? "", /private or local/, u);
});

test("local names are refused", () => {
  for (const u of ["http://localhost/", "http://localhost.:80/", "http://db/", "http://metadata.google.internal/", "http://printer.local/", "http://app.localhost/", "http://x.internal/"]) {
    assert.match(urlProblem(u) ?? "", /local name/, u);
  }
});

test("other schemes, passwords and odd ports are refused", () => {
  for (const u of ["file:///etc/passwd", "ftp://example.org/", "gopher://example.org/", "javascript:alert(1)", "data:text/html,hi", "//example.org", "not an address"]) {
    assert.ok(urlProblem(u), u);
  }
  assert.match(urlProblem("https://user:pass@huskypoint.fi/") ?? "", /name or password/);
  assert.match(urlProblem("https://huskypoint.fi:8443/") ?? "", /port 8443/);
  assert.match(urlProblem("http://huskypoint.fi:6379/") ?? "", /port 6379/);
});

test("a public web address passes, and public addresses are not called private", () => {
  for (const u of ["https://huskypoint.fi/logo.png", "http://www.bearhillhusky.com/", "https://widgets.bokun.io/x", "https://8.8.8.8/", "https://huskypoint.fi:443/"]) {
    assert.equal(urlProblem(u), null, u);
  }
  for (const ip of ["8.8.8.8", "193.166.3.2", "2a00:1450:400f:80d::200e"]) assert.equal(isPrivateAddress(ip), false, ip);
  for (const ip of ["not-an-ip", "", "999.1.1.1"]) assert.equal(isPrivateAddress(ip), true, ip);
});

test("with an allow list only a host we hold for the business is opened", () => {
  const rules = { allowHosts: ["huskypoint.fi"] };
  assert.equal(urlProblem("https://huskypoint.fi/logo.png", rules), null);
  assert.equal(urlProblem("https://www.huskypoint.fi/logo.png", rules), null);
  assert.equal(urlProblem("https://cdn.huskypoint.fi/logo.png", rules), null);
  for (const u of ["https://evil.example.org/logo.png", "https://huskypoint.fi.evil.org/", "https://nothuskypoint.fi/", "https://evil.org/?huskypoint.fi"]) {
    assert.match(urlProblem(u, rules) ?? "", /not an address we hold/, u);
  }
  assert.ok(urlProblem("https://anything.fi/", { allowHosts: [] }));
});

const publicDns = async () => ["193.166.3.2"];
const answer = (status: number, headers: Record<string, string> = {}) => new Response(status === 200 ? "ok" : null, { status, headers });

test("safeFetch refuses before any request when the address is private", async () => {
  let calls = 0;
  const fetch = (async () => (calls++, answer(200))) as unknown as typeof globalThis.fetch;
  await assert.rejects(safeFetch("http://169.254.169.254/latest/meta-data/", {}, {}, { fetch, resolve: publicDns }), UnsafeUrlError);
  await assert.rejects(safeFetch("file:///etc/passwd", {}, {}, { fetch, resolve: publicDns }), UnsafeUrlError);
  assert.equal(calls, 0);
});

test("safeFetch refuses a public name that points at a private address", async () => {
  let calls = 0;
  const fetch = (async () => (calls++, answer(200))) as unknown as typeof globalThis.fetch;
  await assert.rejects(safeFetch("https://rebind.attacker.org/", {}, {}, { fetch, resolve: async () => ["93.184.216.34", "10.0.0.7"] }), /points at a private/);
  await assert.rejects(safeFetch("https://nowhere.attacker.org/", {}, {}, { fetch, resolve: async () => [] }), /does not point anywhere/);
  assert.equal(calls, 0);
});

test("safeFetch follows a redirect by hand and refuses one that leads to a private address or off the allow list", async () => {
  const seen: string[] = [];
  const to = (location: string) =>
    (async (u: string) => {
      seen.push(u);
      return seen.length === 1 ? answer(302, { location }) : answer(200);
    }) as unknown as typeof globalThis.fetch;

  await assert.rejects(safeFetch("https://huskypoint.fi/logo.png", {}, {}, { fetch: to("http://169.254.169.254/latest/"), resolve: publicDns }), /private or local/);
  assert.deepEqual(seen, ["https://huskypoint.fi/logo.png"]);

  seen.length = 0;
  await assert.rejects(safeFetch("https://huskypoint.fi/logo.png", {}, { allowHosts: ["huskypoint.fi"] }, { fetch: to("https://evil.org/x.png"), resolve: publicDns }), /not an address we hold/);

  seen.length = 0;
  await assert.rejects(safeFetch("https://huskypoint.fi/logo.png", {}, {}, { fetch: to("file:///etc/passwd"), resolve: publicDns }), /only http and https/);

  seen.length = 0;
  const ok = await safeFetch("https://huskypoint.fi/logo.png", {}, { allowHosts: ["huskypoint.fi"] }, { fetch: to("/img/logo.png"), resolve: publicDns });
  assert.equal(ok.status, 200);
  assert.deepEqual(seen, ["https://huskypoint.fi/logo.png", "https://huskypoint.fi/img/logo.png"]);
});

test("safeFetch stops after 3 redirects", async () => {
  const loop = (async () => answer(302, { location: "/again" })) as unknown as typeof globalThis.fetch;
  await assert.rejects(safeFetch("https://huskypoint.fi/", {}, {}, { fetch: loop, resolve: publicDns }), /too many redirects/);
});

test("the logo route opens addresses only through safeFetch and never serves a page that can run script", () => {
  const route = readFileSync("src/app/(owner)/earnings/logo/[doorId]/route.ts", "utf8");
  assert.ok(route.includes("safeFetch("));
  assert.ok(!/[^a-zA-Z]fetch\(url/.test(route.replace(/safeFetch\(url/g, "")), "a plain fetch(url) is back in the logo route");
  assert.ok(route.includes("content-security-policy") && route.includes("nosniff"));
});
