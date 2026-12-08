import { eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { frameworks } from "../db/schema";
import { NotFoundError } from "../errors";

export async function getActiveFramework(db: Db) {
  const [row] = await db.select().from(frameworks).where(eq(frameworks.status, "active")).limit(1);
  if (!row) throw new NotFoundError("No active evaluation framework is published.");
  return row;
}

/**
 * Read the active framework and hold a share lock on its row until the transaction ends. A publish
 * must update that row to retire it, so it waits for this transaction, and a transaction that
 * calls this while a publish is in flight waits for the publish. Take it before any device row lock.
 */
export async function lockActiveFramework(tx: Db) {
  // Under READ COMMITTED a read that waited on a publish re-checks the row it found, which is now
  // retired, and never saw the row that became active: it returns nothing. The next read, with a
  // fresh snapshot, finds the new version.
  for (let attempt = 0; attempt < 3; attempt++) {
    const [row] = await tx.select().from(frameworks).where(eq(frameworks.status, "active")).limit(1).for("share");
    if (row) return row;
  }
  throw new NotFoundError("No active evaluation framework is published.");
}

export async function getFrameworkByVersion(db: Db, version: string) {
  const [row] = await db.select().from(frameworks).where(eq(frameworks.version, version)).limit(1);
  return row ?? null;
}
