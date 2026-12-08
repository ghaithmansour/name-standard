import { beforeAll, describe, expect, test } from "vitest";

process.env.PGLITE_DIR = "memory";
delete process.env.DATABASE_URL;

import { eq } from "drizzle-orm";
import { getDb } from "@/server/db/client";
import { staffUsers } from "@/server/db/schema";
import { SIGN_IN_ERROR } from "@/server/auth/policy";
import { addStaff } from "../fixtures/staff";

type Handler = (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
const ctx = (params: Record<string, string> = {}) => ({ params: Promise.resolve(params) });
const json = (url: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`http://test${url}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });

let api: Record<string, { POST: Handler }>;

beforeAll(async () => {
  api = {
    login: await import("@/app/api/v1/staff/login/route"),
    logout: await import("@/app/api/v1/staff/logout/route"),
    password: await import("@/app/api/v1/staff/password/route"),
    users: await import("@/app/api/v1/staff/users/route"),
    reset: await import("@/app/api/v1/staff/users/[id]/reset-password/route"),
    disable: await import("@/app/api/v1/staff/users/[id]/disable/route"),
  } as unknown as typeof api;
});

const cookieOf = (res: Response) => (res.headers.get("set-cookie") ?? "").split(";")[0];

describe("staff auth routes", () => {
  test("login sets the session cookie; a wrong password is 401 sign_in_failed with the generic message", async () => {
    await addStaff(await getDb(), { username: "login-user", password: "correct horse battery" });
    const ok = await api.login.POST(json("/api/v1/staff/login", { username: "login-user", password: "correct horse battery" }), ctx());
    expect(ok.status).toBe(200);
    expect((await ok.json()).data).toEqual({ mustChangePassword: false });
    expect(ok.headers.get("set-cookie")).toMatch(/^ns_staff=.+HttpOnly/);

    const bad = await api.login.POST(json("/api/v1/staff/login", { username: "login-user", password: "nope nope nope" }), ctx());
    expect(bad.status).toBe(401);
    const body = await bad.json();
    expect(body.error).toEqual({ code: "sign_in_failed", message: SIGN_IN_ERROR });
    expect(bad.headers.get("set-cookie")).toBeNull();

    const cross = await api.login.POST(json("/api/v1/staff/login", { username: "login-user", password: "correct horse battery" }, { origin: "https://evil.example" }), ctx());
    expect(cross.status).toBe(403);
  });

  test("logout ends the session", async () => {
    const { cookie } = await addStaff(await getDb(), { username: "logout-user" });
    const out = await api.logout.POST(json("/api/v1/staff/logout", {}, { cookie }), ctx());
    expect(out.status).toBe(200);
    expect(out.headers.get("set-cookie")).toContain("Max-Age=0");
    const again = await api.users.POST(json("/api/v1/staff/users", { username: "x-colleague", displayName: "X", temporaryPassword: "temporary pass 1" }, { cookie }), ctx());
    expect(again.status).toBe(401);
  });

  test("password change replaces the cookie and the old cookie stops working", async () => {
    const { cookie } = await addStaff(await getDb(), { username: "pw-user", password: "correct horse battery" });
    const res = await api.password.POST(json("/api/v1/staff/password", { current: "correct horse battery", next: "a brand new passphrase" }, { cookie }), ctx());
    expect(res.status).toBe(200);
    const fresh = cookieOf(res);
    expect(fresh).toMatch(/^ns_staff=.+/);
    expect(fresh).not.toBe(cookie);
    const body = { username: "pw-colleague", displayName: "PW", temporaryPassword: "temporary pass 1" };
    expect((await api.users.POST(json("/api/v1/staff/users", body, { cookie }), ctx())).status).toBe(401);
    expect((await api.users.POST(json("/api/v1/staff/users", body, { cookie: fresh }), ctx())).status).toBe(200);
  });
});

describe("an account that must change its password", () => {
  const forced = async (username: string) => {
    const db = await getDb();
    const made = await addStaff(db, { username, password: "correct horse battery" });
    await db.update(staffUsers).set({ mustChangePassword: true }).where(eq(staffUsers.id, made.staff.id));
    return made.cookie;
  };

  test("can change its password, then use guarded routes with the new cookie", async () => {
    const cookie = await forced("forced-pw");
    const body = { username: "forced-colleague", displayName: "F", temporaryPassword: "temporary pass 1" };
    const blocked = await api.users.POST(json("/api/v1/staff/users", body, { cookie }), ctx());
    expect(blocked.status).toBe(403);
    expect((await blocked.json()).error.code).toBe("password_change_required");

    const res = await api.password.POST(json("/api/v1/staff/password", { current: "correct horse battery", next: "a brand new passphrase" }, { cookie }), ctx());
    expect(res.status).toBe(200);
    const ok = await api.users.POST(json("/api/v1/staff/users", body, { cookie: cookieOf(res) }), ctx());
    expect(ok.status).toBe(200);
  });

  test("can sign out", async () => {
    const cookie = await forced("forced-out");
    const res = await api.logout.POST(json("/api/v1/staff/logout", {}, { cookie }), ctx());
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toContain("Max-Age=0");
  });
});

describe("staff management routes", () => {
  test("staff can add a colleague, reset their password and disable them", async () => {
    const { cookie } = await addStaff(await getDb(), { username: "manager" });
    const created = await api.users.POST(json("/api/v1/staff/users", { username: "newbie", displayName: "New Bie", temporaryPassword: "temporary pass 1" }, { cookie }), ctx());
    expect(created.status).toBe(200);
    const { id } = (await created.json()).data;

    const reset = await api.reset.POST(json("/x", { temporaryPassword: "another temp pass" }, { cookie }), ctx({ id }));
    expect(reset.status).toBe(200);
    const dis = await api.disable.POST(json("/x", { disabled: true }, { cookie }), ctx({ id }));
    expect(dis.status).toBe(200);
    const signIn = await api.login.POST(json("/api/v1/staff/login", { username: "newbie", password: "another temp pass" }), ctx());
    expect(signIn.status).toBe(401);

    const dup = await api.users.POST(json("/api/v1/staff/users", { username: "newbie", displayName: "Again", temporaryPassword: "temporary pass 1" }, { cookie }), ctx());
    expect(dup.status).toBe(400);

    const notUuid = await api.disable.POST(json("/x", { disabled: true }, { cookie }), ctx({ id: "nope" }));
    expect(notUuid.status).toBe(404);
    const unknown = await api.reset.POST(json("/x", { temporaryPassword: "another temp pass" }, { cookie }), ctx({ id: "00000000-0000-4000-8000-000000000000" }));
    expect(unknown.status).toBe(404);
  });

  test("management routes need a session", async () => {
    const id = "00000000-0000-4000-8000-000000000000";
    const calls = [
      api.users.POST(json("/x", { username: "ghost", displayName: "G", temporaryPassword: "temporary pass 1" }), ctx()),
      api.reset.POST(json("/x", { temporaryPassword: "temporary pass 1" }), ctx({ id })),
      api.disable.POST(json("/x", { disabled: true }), ctx({ id })),
      api.password.POST(json("/x", { current: "a", next: "b" }), ctx()),
      api.logout.POST(json("/x", {}), ctx()),
    ];
    for (const res of await Promise.all(calls)) {
      expect(res.status).toBe(401);
      expect((await res.json()).error.code).toBe("staff_session_required");
    }
  });
});
