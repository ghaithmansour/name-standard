import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Native/WASM-heavy server packages are loaded from node_modules at runtime, not bundled.
  serverExternalPackages: ["@electric-sql/pglite", "@react-pdf/renderer"],
  // Read from disk at runtime: SQL migrations (embedded DB) and the fonts embedded in PDF reports.
  outputFileTracingIncludes: { "/**": ["./drizzle/**", "./assets/fonts/**", "./assets/brand/**"] },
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
