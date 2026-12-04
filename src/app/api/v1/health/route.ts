import { dbMode, getDb } from "@/server/db/client";
import { route } from "@/server/http";
import { getActiveFramework } from "@/server/services/frameworks";

export const GET = route(async () => {
  const f = await getActiveFramework(await getDb());
  return { ok: true, dbMode: dbMode(), framework: { code: f.code, version: f.version, checksum: f.checksum } };
});
