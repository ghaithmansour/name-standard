import { describe, expect, test } from "vitest";
import { canonicalJson, sha256Hex } from "@/engine/canonical";

describe("canonicalJson", () => {
  test("sorts object keys recursively and keeps array order", () => {
    expect(canonicalJson({ b: 1, a: { d: [3, 1], c: true } })).toBe('{"a":{"c":true,"d":[3,1]},"b":1}');
  });

  test("drops undefined properties", () => {
    expect(canonicalJson({ a: 1, x: undefined })).toBe('{"a":1}');
  });

  test("is independent of key insertion order", () => {
    expect(canonicalJson({ x: 1, y: { q: 2, p: 3 } })).toBe(canonicalJson({ y: { p: 3, q: 2 }, x: 1 }));
  });
});

describe("sha256Hex", () => {
  test("matches the published SHA-256 test vector for 'abc'", () => {
    expect(sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});
