import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Windows: a lower-case drive letter in the shell's cwd ("d:\") versus the resolved
// module path ("D:\") makes Vitest load itself twice. Pin root to the canonical path.
const root = realpathSync.native(fileURLToPath(new URL(".", import.meta.url)));

export default defineConfig({
  root,
  resolve: {
    alias: { "@": `${root}/src` },
  },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts"],
    testTimeout: 30000,
    hookTimeout: 60000,
    coverage: { provider: "v8", include: ["src/engine/**", "src/server/**"] },
  },
});
