import "server-only";
import { connection } from "next/server";
import { getDb, type Db } from "./db/client";
import { getActiveFramework } from "./services/frameworks";

/** Database handle for a page render: waits for the request so pages are never prerendered with data. */
export async function pageDb(): Promise<Db> {
  await connection();
  return getDb();
}

/** Grade bands (key + minimum score) of the active framework, for scales and legends. */
export async function gradeBands(db: Db) {
  const f = await getActiveFramework(db);
  return { framework: f, bands: f.definition.grades.map((g) => ({ key: g.key, minScore: g.minScore })) };
}
