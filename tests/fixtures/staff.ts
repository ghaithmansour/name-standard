import { eq } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { staffUsers } from "@/server/db/schema";
import { createStaff, signIn, type Staff } from "@/server/auth/staff";

/** Creates a ready-to-use staff account (no forced password change) and signs it in. */
export async function addStaff(
  db: Db,
  { username = "ada", password = "correct horse battery" }: { username?: string; password?: string } = {},
): Promise<{ staff: Staff; token: string; cookie: string }> {
  const created = await createStaff(db, null, { username, displayName: username, temporaryPassword: password });
  await db.update(staffUsers).set({ mustChangePassword: false }).where(eq(staffUsers.id, created.id));
  const result = await signIn(db, username, password);
  if (!result) throw new Error("fixture sign-in failed");
  return { staff: result.staff, token: result.token, cookie: `ns_staff=${result.token}` };
}
