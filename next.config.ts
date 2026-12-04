import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Native/WASM-heavy server packages are loaded from node_modules at runtime, not bundled.
  serverExternalPackages: ["@electric-sql/pglite", "@react-pdf/renderer"],
  // SQL migrations are read from disk at runtime (first request migrates an empty database).
  outputFileTracingIncludes: { "/**": ["./drizzle/**"] },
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
