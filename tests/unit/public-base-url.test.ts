import { afterEach, expect, test, vi } from "vitest";
import { publicBaseUrl } from "@/server/reports/render";

afterEach(() => vi.unstubAllEnvs());

test("PUBLIC_BASE_URL wins, without a trailing slash", () => {
  vi.stubEnv("PUBLIC_BASE_URL", "https://standard.example/");
  vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "name-standard.vercel.app");
  expect(publicBaseUrl()).toBe("https://standard.example");
});

test("a PUBLIC_BASE_URL given as a bare host gets https, so a QR scan opens it as a web address", () => {
  vi.stubEnv("PUBLIC_BASE_URL", "name-standard.vercel.app");
  expect(publicBaseUrl()).toBe("https://name-standard.vercel.app");
  vi.stubEnv("PUBLIC_BASE_URL", "  standard.example/  ");
  expect(publicBaseUrl()).toBe("https://standard.example");
  vi.stubEnv("PUBLIC_BASE_URL", "http://localhost:3200");
  expect(publicBaseUrl()).toBe("http://localhost:3200");
});

test("on Vercel without PUBLIC_BASE_URL, certificate links use the production domain", () => {
  vi.stubEnv("PUBLIC_BASE_URL", "");
  vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "name-standard.vercel.app");
  expect(publicBaseUrl()).toBe("https://name-standard.vercel.app");
});

test("locally, links point at the dev server", () => {
  vi.stubEnv("PUBLIC_BASE_URL", "");
  vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "");
  expect(publicBaseUrl()).toBe("http://localhost:3000");
});
