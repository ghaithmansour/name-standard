import { afterEach, describe, expect, test, vi } from "vitest";
import { clearedSessionCookie, readSessionToken, sameOrigin, sessionCookie } from "@/server/auth/cookies";

afterEach(() => vi.unstubAllEnvs());

const req = (headers: Record<string, string> = {}, url = "http://site.test/api/v1/x") => new Request(url, { headers });

describe("session cookie", () => {
  test("carries the fixed attributes", () => {
    const c = sessionCookie("abc");
    expect(c).toContain("ns_staff=abc");
    expect(c).toContain("HttpOnly; Path=/; SameSite=Lax; Max-Age=604800");
    expect(c).not.toContain("Secure");
  });

  test("adds Secure only in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(sessionCookie("abc")).toContain("Secure");
    expect(clearedSessionCookie()).toContain("Secure");
  });

  test("a cleared cookie expires immediately", () => {
    expect(clearedSessionCookie()).toContain("Max-Age=0");
  });
});

describe("readSessionToken", () => {
  test("finds ns_staff among other cookies", () => {
    expect(readSessionToken(req({ cookie: "a=1; ns_staff=tok_en-1; b=2" }))).toBe("tok_en-1");
  });
  test("is undefined when absent", () => {
    expect(readSessionToken(req({ cookie: "a=1" }))).toBeUndefined();
    expect(readSessionToken(req())).toBeUndefined();
  });
});

describe("sameOrigin", () => {
  test("true without an Origin header", () => expect(sameOrigin(req())).toBe(true));
  test("true when Origin matches the request host", () => expect(sameOrigin(req({ origin: "http://site.test" }))).toBe(true));
  test("true when Origin matches x-forwarded-host", () =>
    expect(sameOrigin(req({ origin: "https://public.example", "x-forwarded-host": "public.example" }))).toBe(true));
  test("false for a different origin", () => expect(sameOrigin(req({ origin: "https://evil.example" }))).toBe(false));
  test("false for an unparseable origin", () => expect(sameOrigin(req({ origin: "null" }))).toBe(false));
});
