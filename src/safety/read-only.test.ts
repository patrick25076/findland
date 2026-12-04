import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { readOnly } from "@/safety/read-only";

test("read-only unless FINDLAND_READ_ONLY is 0", () => {
  assert.equal(readOnly({}), true);
  assert.equal(readOnly({ FINDLAND_READ_ONLY: "1" }), true);
  assert.equal(readOnly({ FINDLAND_READ_ONLY: " 0 " }), false);
});

test("the MCP route leaves out every tool not marked read-only while read-only", () => {
  const route = readFileSync("src/app/api/mcp/route.ts", "utf8");
  assert.match(route, /if \(readOnly\(\) && config\.annotations\?\.readOnlyHint !== true\) return undefined;/);
});
