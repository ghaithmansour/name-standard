import { eq } from "drizzle-orm";
import { frameworkChecksum, NSF_1_0 } from "@/engine/frameworks/nsf-1.0";
import type { FrameworkDefinition } from "@/engine/types";
import type { Db } from "@/server/db/client";
import { frameworks } from "@/server/db/schema";

/** Test only: retires the active framework and activates a changed copy of NSF 1.0 under a new version. */
export async function activateVariant(db: Db, version: string, mutate: (d: FrameworkDefinition) => void): Promise<void> {
  const definition = structuredClone(NSF_1_0);
  definition.version = version;
  mutate(definition);
  await db.transaction(async (tx) => {
    await tx.update(frameworks).set({ status: "retired" }).where(eq(frameworks.status, "active"));
    await tx.insert(frameworks).values({
      code: definition.code,
      version,
      name: definition.name,
      status: "active",
      definition,
      checksum: frameworkChecksum(definition),
      publishedAt: new Date(),
    });
  });
}
