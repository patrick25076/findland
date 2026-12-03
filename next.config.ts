import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // The script the form channel sends to a boat machine is read from disk at run time.
  outputFileTracingIncludes: { "/api/form/fill": ["./browser/boat/remote-fill.mjs"] },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
