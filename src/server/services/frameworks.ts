import { eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { frameworks } from "../db/schema";
import { NotFoundError } from "../errors";

export async function getActiveFramework(db: Db) {
  const [row] = await db.select().from(frameworks).where(eq(frameworks.status, "active")).limit(1);
  if (!row) throw new NotFoundError("No active evaluation framework is published.");
  return row;
}

export async function getFrameworkByVersion(db: Db, version: string) {
  const [row] = await db.select().from(frameworks).where(eq(frameworks.version, version)).limit(1);
  return row ?? null;
}
