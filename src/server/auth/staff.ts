import { randomBytes, timingSafeEqual } from "node:crypto";
import { and, asc, count, eq, isNull, lte, or, sql } from "drizzle-orm";
import { sha256Hex } from "@/engine/canonical";
import type { Db } from "../db/client";
import { activityLog, staffSessions, staffUsers } from "../db/schema";
import { NotFoundError, ValidationError } from "../errors";
import { hashPassword, verifyPassword, checkNewPassword } from "./password";
import { LOCKOUT_ATTEMPTS, LOCKOUT_MS, SESSION_IDLE_MS, SESSION_MAX_MS } from "./policy";

export interface Staff {
  id: string;
  username: string;
  displayName: string;
  mustChangePassword: boolean;
}

type StaffRow = typeof staffUsers.$inferSelect;

const USERNAME_RULE = /^[a-z0-9._-]{3,40}$/;
const USERNAME_RULE_TEXT = "Usernames are 3–40 characters: letters, digits, dot, dash or underscore.";
const TOUCH_AFTER_MS = 60_000;

const toStaff = (u: StaffRow): Staff => ({
  id: u.id,
  username: u.username,
  displayName: u.displayName,
  mustChangePassword: u.mustChangePassword,
});

const normaliseUsername = (raw: string) => raw.trim().toLowerCase();

let dummyHash: Promise<string> | undefined;
/** A real hash of a random string, so an unknown username costs the same as a wrong password. */
const getDummyHash = () => (dummyHash ??= hashPassword(randomBytes(16).toString("hex")));

function digestEquals(a: string, b: string): boolean {
  return timingSafeEqual(Buffer.from(sha256Hex(a), "hex"), Buffer.from(sha256Hex(b), "hex"));
}

async function log(db: Db, actorId: string | null, text: string) {
  await db.insert(activityLog).values({ kind: "staff", text, actorId });
}

async function startSession(db: Db, userId: string, now: Date): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db.insert(staffSessions).values({
    tokenHash: sha256Hex(token),
    userId,
    createdAt: now,
    lastSeenAt: now,
    expiresAt: new Date(now.getTime() + SESSION_MAX_MS),
  });
  return token;
}

async function findByUsername(db: Db, username: string): Promise<StaffRow | undefined> {
  const [row] = await db.select().from(staffUsers).where(eq(staffUsers.username, username));
  return row;
}

async function getUser(db: Db, id: string): Promise<StaffRow> {
  const [row] = await db.select().from(staffUsers).where(eq(staffUsers.id, id));
  if (!row) throw new NotFoundError("That staff account no longer exists.");
  return row;
}

function validateNew(input: { username: string; displayName: string; temporaryPassword: string }) {
  const username = normaliseUsername(input.username);
  if (!USERNAME_RULE.test(username)) {
    throw new ValidationError(USERNAME_RULE_TEXT);
  }
  const displayName = input.displayName.trim();
  if (displayName.length < 1 || displayName.length > 80) {
    throw new ValidationError("A display name is 1–80 characters.");
  }
  const problem = checkNewPassword(input.temporaryPassword);
  if (problem) throw new ValidationError(problem);
  return { username, displayName };
}

/** Inserts an account; resolves to undefined when the username already exists. */
async function insertStaff(
  db: Db,
  values: { username: string; displayName: string; password: string; createdBy: string | null },
): Promise<StaffRow | undefined> {
  const passwordHash = await hashPassword(values.password);
  const [row] = await db
    .insert(staffUsers)
    .values({
      username: values.username,
      displayName: values.displayName,
      passwordHash,
      mustChangePassword: true,
      createdBy: values.createdBy,
    })
    .onConflictDoNothing({ target: staffUsers.username })
    .returning();
  return row;
}

export async function createStaff(
  db: Db,
  actor: Staff | null,
  input: { username: string; displayName: string; temporaryPassword: string },
): Promise<Staff> {
  const { username, displayName } = validateNew(input);
  const row = await insertStaff(db, {
    username,
    displayName,
    password: input.temporaryPassword,
    createdBy: actor?.id ?? null,
  });
  if (!row) throw new ValidationError("That username is taken.");
  await log(db, actor?.id ?? null, `${actor?.displayName ?? "An administrator"} added ${displayName}`);
  return toStaff(row);
}

/** Creates the first account from ADMIN_USERNAME / ADMIN_INITIAL_PASSWORD when those match the submitted credentials. */
async function bootstrap(db: Db, username: string, password: string): Promise<StaffRow | undefined> {
  const envUser = process.env.ADMIN_USERNAME;
  const envPassword = process.env.ADMIN_INITIAL_PASSWORD;
  if (!envUser || !envPassword) return undefined;
  const [{ n }] = await db.select({ n: count() }).from(staffUsers);
  if (n > 0) return undefined;
  if (!USERNAME_RULE.test(normaliseUsername(envUser))) {
    // A configuration mistake only the operator can fix; visitors still get the generic sign-in error.
    console.error(`[staff] ADMIN_USERNAME is not a valid username, so the first staff account cannot be created. ${USERNAME_RULE_TEXT} Change it and redeploy.`);
    return undefined;
  }
  const userOk = digestEquals(username, normaliseUsername(envUser));
  const passwordOk = digestEquals(password, envPassword);
  if (!userOk || !passwordOk) return undefined;
  return insertStaff(db, { username, displayName: username, password, createdBy: null });
}

export async function signIn(
  db: Db,
  rawUsername: string,
  password: string,
  now: Date = new Date(),
): Promise<{ staff: Staff; token: string } | null> {
  const username = normaliseUsername(rawUsername);
  let user = await findByUsername(db, username);

  if (!user) {
    const created = await bootstrap(db, username, password);
    // A concurrent bootstrap may have created it first: re-read and verify normally.
    user = created ?? (await findByUsername(db, username));
    if (!user) {
      await verifyPassword(password, await getDummyHash());
      return null;
    }
  }

  const passwordOk = await verifyPassword(password, user.passwordHash);
  if (user.disabledAt) return null;
  if (user.lockedUntil && user.lockedUntil > now) return null;

  if (!passwordOk) {
    // Counted in SQL so parallel wrong attempts cannot overwrite each other's increments.
    const lockedUntil = new Date(now.getTime() + LOCKOUT_MS);
    await db
      .update(staffUsers)
      .set({
        failedLogins: sql`CASE WHEN ${staffUsers.failedLogins} + 1 >= ${LOCKOUT_ATTEMPTS} THEN 0 ELSE ${staffUsers.failedLogins} + 1 END`,
        lockedUntil: sql`CASE WHEN ${staffUsers.failedLogins} + 1 >= ${LOCKOUT_ATTEMPTS} THEN ${lockedUntil.toISOString()}::timestamptz ELSE ${staffUsers.lockedUntil} END`,
      })
      .where(eq(staffUsers.id, user.id));
    return null;
  }

  // Refuse if a lock was set while the password was being checked.
  const updated = await db
    .update(staffUsers)
    .set({ failedLogins: 0, lockedUntil: null, lastLoginAt: now })
    .where(and(eq(staffUsers.id, user.id), or(isNull(staffUsers.lockedUntil), lte(staffUsers.lockedUntil, now))))
    .returning({ id: staffUsers.id });
  if (updated.length === 0) return null;
  const token = await startSession(db, user.id, now);
  await log(db, user.id, `${user.displayName} signed in`);
  return { staff: toStaff(user), token };
}

export async function getStaffBySession(db: Db, token: string | undefined, now: Date = new Date()): Promise<Staff | null> {
  if (!token) return null;
  const [row] = await db
    .select({ session: staffSessions, user: staffUsers })
    .from(staffSessions)
    .innerJoin(staffUsers, eq(staffSessions.userId, staffUsers.id))
    .where(eq(staffSessions.tokenHash, sha256Hex(token)));
  if (!row || row.user.disabledAt) return null;
  const { session } = row;
  if (now >= session.expiresAt) return null;
  const idleMs = now.getTime() - session.lastSeenAt.getTime();
  if (idleMs > SESSION_IDLE_MS) return null;
  if (idleMs > TOUCH_AFTER_MS) {
    await db.update(staffSessions).set({ lastSeenAt: now }).where(eq(staffSessions.id, session.id));
  }
  return toStaff(row.user);
}

export async function signOut(db: Db, token: string): Promise<void> {
  await db.delete(staffSessions).where(eq(staffSessions.tokenHash, sha256Hex(token)));
}

export async function resetStaffPassword(db: Db, actor: Staff, userId: string, temporaryPassword: string): Promise<void> {
  const problem = checkNewPassword(temporaryPassword);
  if (problem) throw new ValidationError(problem);
  const target = await getUser(db, userId);
  const passwordHash = await hashPassword(temporaryPassword);
  await db
    .update(staffUsers)
    .set({ passwordHash, mustChangePassword: true, failedLogins: 0, lockedUntil: null })
    .where(eq(staffUsers.id, userId));
  await db.delete(staffSessions).where(eq(staffSessions.userId, userId));
  await log(db, actor.id, `${actor.displayName} reset ${target.displayName}'s password`);
}

/** Advisory lock key that serialises disabling accounts (any constant unique to this purpose). */
const DISABLE_LOCK_KEY = 7_340_011;

/** Disables an account unless it would leave none enabled; false when refused. */
async function disableUnlessLast(db: Db, userId: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    // Under READ COMMITTED two disables of different accounts would each still see the other one
    // enabled; taking turns makes the second see the first's result.
    await tx.execute(sql`select pg_advisory_xact_lock(${DISABLE_LOCK_KEY})`);
    const updated = await tx
      .update(staffUsers)
      .set({ disabledAt: new Date() })
      .where(and(eq(staffUsers.id, userId), sql`exists (select 1 from ${staffUsers} as other where other.disabled_at is null and other.id <> ${userId})`))
      .returning({ id: staffUsers.id });
    return updated.length > 0;
  });
}

export async function setStaffDisabled(db: Db, actor: Staff, userId: string, disabled: boolean): Promise<void> {
  const target = await getUser(db, userId);
  if (disabled) {
    if (userId === actor.id) throw new ValidationError("You can't disable your own account.");
    // The guard lives in the write itself, so a colleague's disable landing meanwhile is seen.
    if (!(await disableUnlessLast(db, userId))) throw new ValidationError("At least one staff account must stay enabled.");
    await db.delete(staffSessions).where(eq(staffSessions.userId, userId));
  } else {
    await db.update(staffUsers).set({ disabledAt: null }).where(eq(staffUsers.id, userId));
  }
  await log(db, actor.id, `${actor.displayName} ${disabled ? "disabled" : "re-enabled"} ${target.displayName}`);
}

export async function changeOwnPassword(db: Db, staff: Staff, current: string, next: string): Promise<{ token: string }> {
  const user = await getUser(db, staff.id);
  if (!(await verifyPassword(current, user.passwordHash))) throw new ValidationError("Your current password is not right.");
  const problem = checkNewPassword(next);
  if (problem) throw new ValidationError(problem);
  if (next === current) throw new ValidationError("Choose a password you haven't just used.");
  const passwordHash = await hashPassword(next);
  const token = await db.transaction(async (tx) => {
    await tx.update(staffUsers).set({ passwordHash, mustChangePassword: false }).where(eq(staffUsers.id, user.id));
    await tx.delete(staffSessions).where(eq(staffSessions.userId, user.id));
    return startSession(tx as unknown as Db, user.id, new Date());
  });
  await log(db, user.id, `${user.displayName} changed their password`);
  return { token };
}

export async function listStaff(
  db: Db,
): Promise<(Staff & { disabled: boolean; lastLoginAt: string | null; createdAt: string })[]> {
  const rows = await db.select().from(staffUsers).orderBy(asc(staffUsers.createdAt), asc(staffUsers.username));
  return rows.map((u) => ({
    ...toStaff(u),
    disabled: u.disabledAt !== null,
    lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
    createdAt: u.createdAt.toISOString(),
  }));
}
