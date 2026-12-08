import { describe, expect, it } from "vitest";
import { randomBytes, scrypt } from "node:crypto";
import { promisify } from "node:util";
import { checkNewPassword, hashPassword, verifyPassword } from "@/server/auth/password";

const scryptAsync = promisify(scrypt) as (
  pw: string,
  salt: Buffer,
  keylen: number,
  opts: object,
) => Promise<Buffer>;

describe("password hashing", () => {
  it("verifies its own password", async () => {
    const h = await hashPassword("correct horse battery");
    expect(h.startsWith("scrypt$16384$8$1$")).toBe(true);
    expect(await verifyPassword("correct horse battery", h)).toBe(true);
  });

  it("rejects the wrong password", async () => {
    const h = await hashPassword("correct horse battery");
    expect(await verifyPassword("wrong horse battery", h)).toBe(false);
  });

  it("salts each hash", async () => {
    const a = await hashPassword("same password here");
    const b = await hashPassword("same password here");
    expect(a).not.toBe(b);
  });

  it("reads parameters from the stored string", async () => {
    const salt = randomBytes(16);
    const key = await scryptAsync("low cost password", salt, 64, { N: 1024, r: 8, p: 1 });
    const stored = `scrypt$1024$8$1$${salt.toString("base64url")}$${key.toString("base64url")}`;
    expect(await verifyPassword("low cost password", stored)).toBe(true);
    expect(await verifyPassword("other password", stored)).toBe(false);
  });

  it("returns false for malformed strings", async () => {
    for (const s of ["", "garbage", "scrypt$x$8$1$aa$bb", "bcrypt$16384$8$1$aa$bb", "scrypt$16384$8$1$aa"]) {
      expect(await verifyPassword("pw", s)).toBe(false);
    }
  });
});

describe("checkNewPassword", () => {
  it("rejects short passwords", () => {
    expect(checkNewPassword("short")).toBe("Use at least 12 characters.");
  });
  it("accepts 12 characters", () => {
    expect(checkNewPassword("a".repeat(12))).toBeNull();
  });
});
