import { eq, isNull } from "drizzle-orm";
import { afterEach, describe, expect, test, vi } from "vitest";
import {
  changeOwnPassword,
  createStaff,
  getStaffBySession,
  listStaff,
  resetStaffPassword,
  setStaffDisabled,
  signIn,
  signOut,
} from "@/server/auth/staff";
import { createTestDb } from "@/server/db/client";
import { activityLog, staffSessions, staffUsers } from "@/server/db/schema";
import { ValidationError } from "@/server/errors";
import { getDashboard } from "@/server/services/dashboard";
import { addStaff } from "../fixtures/staff";

const PW = "correct horse battery";
const T0 = new Date("2026-12-01T09:00:00Z");
const after = (ms: number) => new Date(T0.getTime() + ms);
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

afterEach(() => vi.unstubAllEnvs());

describe("sign-in and sessions", () => {
  test("signs in with the right password and returns a working session", async () => {
    const db = await createTestDb();
    await createStaff(db, null, { username: "  Ada ", displayName: "Ada L", temporaryPassword: PW });
    const res = await signIn(db, "ada", PW, T0);
    expect(res?.staff).toMatchObject({ username: "ada", displayName: "Ada L", mustChangePassword: true });
    const me = await getStaffBySession(db, res!.token, after(MIN));
    expect(me?.username).toBe("ada");
    const [row] = await db.select().from(staffSessions);
    expect(row.tokenHash).not.toBe(res!.token);
    expect(await getStaffBySession(db, undefined, T0)).toBeNull();
    expect(await getStaffBySession(db, "nope", T0)).toBeNull();
    await signOut(db, res!.token);
    expect(await getStaffBySession(db, res!.token, after(2 * MIN))).toBeNull();
  });

  test("wrong password, unknown user and disabled user all return null", async () => {
    const db = await createTestDb();
    const { staff } = await addStaff(db, { username: "ada" });
    const other = await addStaff(db, { username: "bob" });
    expect(await signIn(db, "ada", "wrong password here", T0)).toBeNull();
    expect(await signIn(db, "ghost", PW, T0)).toBeNull();
    await setStaffDisabled(db, other.staff, staff.id, true);
    expect(await signIn(db, "ada", PW, T0)).toBeNull();
  });

  test("five failures lock the account for 15 minutes, even with the right password", async () => {
    const db = await createTestDb();
    await addStaff(db);
    for (let i = 0; i < 5; i++) expect(await signIn(db, "ada", "wrong password here", T0)).toBeNull();
    expect(await signIn(db, "ada", PW, after(14 * MIN))).toBeNull();
    expect(await signIn(db, "ada", PW, after(16 * MIN))).not.toBeNull();
  });

  test("parallel wrong attempts still lock the account", async () => {
    const db = await createTestDb();
    await addStaff(db);
    await Promise.all(Array.from({ length: 10 }, () => signIn(db, "ada", "wrong password here", T0)));
    expect(await signIn(db, "ada", PW, after(MIN))).toBeNull();
    expect(await signIn(db, "ada", PW, after(16 * MIN))).not.toBeNull();
  });

  test("a session ends after 12 hours idle and after 7 days even when active", async () => {
    const db = await createTestDb();
    await addStaff(db);
    const idle = (await signIn(db, "ada", PW, T0))!;
    expect(await getStaffBySession(db, idle.token, after(11 * HOUR))).not.toBeNull();
    expect(await getStaffBySession(db, idle.token, after(11 * HOUR + 13 * HOUR))).toBeNull();

    const active = (await signIn(db, "ada", PW, T0))!;
    for (let h = 11; h <= 7 * 24 - 2; h += 11) expect(await getStaffBySession(db, active.token, after(h * HOUR))).not.toBeNull();
    expect(await getStaffBySession(db, active.token, after(7 * DAY - HOUR))).not.toBeNull();
    expect(await getStaffBySession(db, active.token, after(7 * DAY - MIN))).not.toBeNull();
    // only 1 h 2 min since the last touch, so only the 7-day absolute limit can end it
    expect(await getStaffBySession(db, active.token, after(7 * DAY + MIN))).toBeNull();
  });
});

describe("bootstrap", () => {
  test("first sign-in with the bootstrap variables creates a must-change account; ignored once an account exists", async () => {
    const db = await createTestDb();
    vi.stubEnv("ADMIN_USERNAME", "Root");
    vi.stubEnv("ADMIN_INITIAL_PASSWORD", "initial password 1");
    expect(await signIn(db, "root", "not the password", T0)).toBeNull();
    expect(await db.$count(staffUsers)).toBe(0);
    const res = await signIn(db, "root", "initial password 1", T0);
    expect(res?.staff).toMatchObject({ username: "root", displayName: "root", mustChangePassword: true });
    expect(await db.$count(staffUsers)).toBe(1);

    vi.stubEnv("ADMIN_USERNAME", "other");
    vi.stubEnv("ADMIN_INITIAL_PASSWORD", "another password 2");
    expect(await signIn(db, "other", "another password 2", T0)).toBeNull();
    expect(await db.$count(staffUsers)).toBe(1);
  });

  test("an ADMIN_USERNAME that breaks the username rule is reported in the server log, not to the visitor", async () => {
    const db = await createTestDb();
    vi.stubEnv("ADMIN_USERNAME", "admin@agency.gov");
    vi.stubEnv("ADMIN_INITIAL_PASSWORD", "initial password 1");
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect(await signIn(db, "admin@agency.gov", "initial password 1", T0)).toBeNull();
      expect(logged).toHaveBeenCalledWith(expect.stringMatching(/ADMIN_USERNAME .*3–40 characters: letters, digits, dot, dash or underscore/));
    } finally {
      logged.mockRestore();
    }
    expect(await db.$count(staffUsers)).toBe(0);
  });

  test("without the variables nothing is created", async () => {
    const db = await createTestDb();
    expect(await signIn(db, "root", "initial password 1", T0)).toBeNull();
    expect(await db.$count(staffUsers)).toBe(0);
  });

  test("two concurrent bootstrap sign-ins create one account", async () => {
    const db = await createTestDb();
    vi.stubEnv("ADMIN_USERNAME", "root");
    vi.stubEnv("ADMIN_INITIAL_PASSWORD", "initial password 1");
    const [a, b] = await Promise.all([signIn(db, "root", "initial password 1", T0), signIn(db, "root", "initial password 1", T0)]);
    expect(a).not.toBeNull();
    expect(b).not.toBeNull();
    expect(await db.$count(staffUsers)).toBe(1);
  });
});

describe("management", () => {
  test("resetting a password ends that user's sessions and forces a change", async () => {
    const db = await createTestDb();
    const admin = await addStaff(db, { username: "ada" });
    const bob = await addStaff(db, { username: "bob" });
    await resetStaffPassword(db, admin.staff, bob.staff.id, "a brand new temp pw");
    expect(await getStaffBySession(db, bob.token)).toBeNull();
    const res = await signIn(db, "bob", "a brand new temp pw");
    expect(res?.staff.mustChangePassword).toBe(true);
    await expect(resetStaffPassword(db, admin.staff, bob.staff.id, "short")).rejects.toBeInstanceOf(ValidationError);
  });

  test("changing your own password ends your other sessions but returns a new one", async () => {
    const db = await createTestDb();
    const ada = await addStaff(db);
    const other = (await signIn(db, "ada", PW))!;
    await expect(changeOwnPassword(db, ada.staff, "wrong current pw", "a new password 99")).rejects.toThrow("Your current password is not right.");
    await expect(changeOwnPassword(db, ada.staff, PW, PW)).rejects.toThrow("Choose a password you haven't just used.");
    await expect(changeOwnPassword(db, ada.staff, PW, "short")).rejects.toBeInstanceOf(ValidationError);
    const { token } = await changeOwnPassword(db, ada.staff, PW, "a new password 99");
    expect(await getStaffBySession(db, ada.token)).toBeNull();
    expect(await getStaffBySession(db, other.token)).toBeNull();
    expect((await getStaffBySession(db, token))?.username).toBe("ada");
    expect(await signIn(db, "ada", PW)).toBeNull();
    expect(await signIn(db, "ada", "a new password 99")).not.toBeNull();
  });

  test("you can't disable yourself or the last enabled account; disabling ends sessions", async () => {
    const db = await createTestDb();
    const ada = await addStaff(db, { username: "ada" });
    await expect(setStaffDisabled(db, ada.staff, ada.staff.id, true)).rejects.toThrow("You can't disable your own account.");
    const bob = await addStaff(db, { username: "bob" });
    await setStaffDisabled(db, ada.staff, bob.staff.id, true);
    expect(await getStaffBySession(db, bob.token)).toBeNull();
    // bob is disabled, ada is the last enabled account; a disabled actor cannot disable her either
    await expect(setStaffDisabled(db, bob.staff, ada.staff.id, true)).rejects.toThrow("At least one staff account must stay enabled.");
    await setStaffDisabled(db, ada.staff, bob.staff.id, false);
    expect((await signIn(db, "bob", PW))?.staff.username).toBe("bob");
    const list = await listStaff(db);
    expect(list.map((s) => [s.username, s.disabled])).toEqual([["ada", false], ["bob", false]]);
  });

  test("two staff disabling each other at once leave one account enabled", async () => {
    const db = await createTestDb();
    const ada = await addStaff(db, { username: "ada" });
    const bob = await addStaff(db, { username: "bob" });
    // The two requests interleave at every await, so each reads the other as still enabled.
    const results = await Promise.allSettled([setStaffDisabled(db, ada.staff, bob.staff.id, true), setStaffDisabled(db, bob.staff, ada.staff.id, true)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const refused = results.find((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(refused?.reason).toBeInstanceOf(ValidationError);
    expect(refused?.reason.message).toBe("At least one staff account must stay enabled.");
    expect(await db.$count(staffUsers, isNull(staffUsers.disabledAt))).toBe(1);
  });

  test("usernames are case-insensitive and validated", async () => {
    const db = await createTestDb();
    await createStaff(db, null, { username: "Ada.L", displayName: "Ada", temporaryPassword: PW });
    await expect(createStaff(db, null, { username: "ADA.l", displayName: "Other", temporaryPassword: PW })).rejects.toThrow("That username is taken.");
    for (const bad of ["ab", "has space", "x".repeat(41), "naïve"]) {
      await expect(createStaff(db, null, { username: bad, displayName: "X", temporaryPassword: PW })).rejects.toThrow(
        "Usernames are 3–40 characters: letters, digits, dot, dash or underscore.",
      );
    }
    await expect(createStaff(db, null, { username: "okname", displayName: "", temporaryPassword: PW })).rejects.toBeInstanceOf(ValidationError);
    await expect(createStaff(db, null, { username: "okname", displayName: "x".repeat(81), temporaryPassword: PW })).rejects.toBeInstanceOf(ValidationError);
    expect((await signIn(db, " ADA.L ", PW, T0))?.staff.username).toBe("ada.l");
  });
});

describe("activity", () => {
  test("management actions are logged with the actor, and the public feed hides staff entries", async () => {
    const db = await createTestDb();
    const ada = await addStaff(db, { username: "ada" });
    const bob = await createStaff(db, ada.staff, { username: "bob", displayName: "Bob", temporaryPassword: PW });
    await resetStaffPassword(db, ada.staff, bob.id, "another temp password");
    await setStaffDisabled(db, ada.staff, bob.id, true);
    const rows = await db.select().from(activityLog).where(eq(activityLog.kind, "staff"));
    const texts = rows.map((r) => r.text);
    expect(texts).toEqual(expect.arrayContaining(["ada signed in", "ada added Bob", "ada reset Bob's password", "ada disabled Bob"]));
    expect(rows.find((r) => r.text === "ada added Bob")?.actorId).toBe(ada.staff.id);
    const feed = (await getDashboard(db)).recentActivity;
    expect(feed.some((a) => a.kind === "staff")).toBe(false);
  });
});
