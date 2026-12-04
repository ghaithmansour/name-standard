// Windows: when the shell's cwd has a lower-case drive letter ("d:\") Vitest resolves
// itself twice ("d:" vs "D:") and fails with "failed to find the current suite".
// Re-launch Vitest from the canonical path so every module resolves to one identity.
import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";

const cwd = realpathSync.native(process.cwd());
const vitestBin = `${cwd}/node_modules/vitest/vitest.mjs`;
const result = spawnSync(process.execPath, [vitestBin, ...process.argv.slice(2)], { cwd, stdio: "inherit" });
process.exit(result.status ?? 1);
