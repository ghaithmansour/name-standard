import { getDb } from "@/server/db/client";
import { route } from "@/server/http";
import { getActiveFramework } from "@/server/services/frameworks";

export const GET = route(async () => {
  const f = await getActiveFramework(await getDb());
  return { code: f.code, version: f.version, name: f.name, status: f.status, checksum: f.checksum, publishedAt: f.publishedAt?.toISOString() ?? null, definition: f.definition };
});
