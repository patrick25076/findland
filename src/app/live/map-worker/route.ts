import { readFile } from "node:fs/promises";
import path from "node:path";

// MapLibre finds its worker next to its own file, which a bundler moves. We serve the worker from here.
const workerPath = path.join(process.cwd(), "node_modules", "maplibre-gl", "dist", "maplibre-gl-worker.mjs");

export async function GET() {
  const body = await readFile(workerPath, "utf8");
  return new Response(body, {
    headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "public, max-age=86400" },
  });
}
