// FindLand MCP server on Railway, as Infrastructure as Code (Railway's replacement for railway.json, which new
// services can no longer use). Not applied yet and not run through `railway config plan`: written from Railway's
// docs. Railway reads `.railway/railway.ts` from the repository root, so to use it, merge this service into the
// team's root file. The same settings by hand are in README.md, "Deploy on Railway".
import { defineRailway, github, preserve, project, service, volume } from "railway/iac";

export default defineRailway(() => {
  const receipts = volume("findland-mcp-receipts", { sizeMB: 512 });

  const mcp = service("findland-mcp", {
    source: github("patrick25076/findland", { rootDirectory: "mcp-server" }), // builds mcp-server/Dockerfile
    healthcheck: "/healthz",
    volumeMounts: { "/data": receipts },
    env: {
      FINDLAND_UPSTREAM_MCP: "https://findland.app/api/mcp",
      FINDLAND_RECEIPTS_PATH: "/data/receipts.jsonl",
      RAILWAY_RUN_UID: "0", // the image runs as a non-root user; Railway volumes need this to be writable
      FINDLAND_PUBLIC_URL: preserve(), // set once in the dashboard, never moved after a connector is added
      FINDLAND_RECEIPT_KEY: preserve(), // secret: set in the dashboard only
    },
  });

  return project("findland", { resources: [mcp] });
});
