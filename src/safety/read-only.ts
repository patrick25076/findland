// Read-only (the owner's decision, 5 December, after the event): FindLand finds and shows businesses and books
// nothing. Every MCP tool not marked read-only is left out of /api/mcp (src/app/api/mcp/route.ts). The connector
// server has the same switch (FINDLAND_READ_ONLY in mcp-server). Set FINDLAND_READ_ONLY=0 to offer them again.

/** Read-only unless FINDLAND_READ_ONLY is "0". */
export function readOnly(env: Record<string, string | undefined> = process.env): boolean {
  return env.FINDLAND_READ_ONLY?.trim() !== "0";
}
