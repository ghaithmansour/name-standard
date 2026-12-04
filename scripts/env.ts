import { existsSync } from "node:fs";

/** Load .env.local then .env (first wins), like Next.js does, for CLI scripts. */
export function loadEnv() {
  for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);
}
