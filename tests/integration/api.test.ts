import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";

process.env.PGLITE_DIR = "memory";
delete process.env.DATABASE_URL;

import { eq } from "drizzle-orm";
import { getDb } from "@/server/db/client";
import { staffUsers } from "@/server/db/schema";
import { addStaff } from "../fixtures/staff";

type Handler = (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
const ctx = (params: Record<string, string> = {}) => ({ params: Promise.resolve(params) });
const json = (url: string, method: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`http://test${url}`, { method, headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
const get = (url: string) => new Request(`http://test${url}`);

let api: Record<string, { GET?: Handler; POST?: Handler; PATCH?: Handler }>;

beforeAll(async () => {
  api = {
    devices: await import("@/app/api/v1/devices/route"),
    device: await import("@/app/api/v1/devices/[slug]/route"),
    deviceEvidence: await import("@/app/api/v1/devices/[slug]/evidence/route"),
    framework: await import("@/app/api/v1/frameworks/active/route"),
    evaluations: await import("@/app/api/v1/evaluations/route"),
    evaluation: await import("@/app/api/v1/evaluations/[id]/route"),
    evidence: await import("@/app/api/v1/evidence/[id]/route"),
    certificates: await import("@/app/api/v1/certificates/route"),
    verify: await import("@/app/api/v1/certificates/[code]/verify/route"),
    revoke: await import("@/app/api/v1/certificates/[code]/revoke/route"),
    compare: await import("@/app/api/v1/compare/route"),
    recommendations: await import("@/app/api/v1/recommendations/route"),
    procurement: await import("@/app/api/v1/procurement/analyze/route"),
    reset: await import("@/app/api/v1/demo/reset/route"),
    health: await import("@/app/api/v1/health/route"),
  } as unknown as typeof api;
});

afterEach(() => vi.unstubAllEnvs());

let n = 0;
async function staffCookie(): Promise<string> {
  return (await addStaff(await getDb(), { username: `writer-${++n}` })).cookie;
}

describe("read endpoints", () => {
  test("GET /devices lists 10–20 devices and filters by category", async () => {
    const res = await api.devices.GET!(get("/api/v1/devices"), ctx());
    expect(res.status).toBe(200);
    const { data } = await res.json();
    expect(data.length).toBeGreaterThanOrEqual(10);
    expect(data.length).toBeLessThanOrEqual(20);
    const desk = await (await api.devices.GET!(get("/api/v1/devices?category=ai_desktop"), ctx())).json();
    expect(desk.data.every((d: { category: string }) => d.category === "ai_desktop")).toBe(true);
  });

  test("GET /devices rejects an unknown category", async () => {
    const res = await api.devices.GET!(get("/api/v1/devices?category=toaster"), ctx());
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("invalid_request");
  });

  test("GET /devices/{slug} returns detail; unknown slug is 404", async () => {
    const ok = await api.device.GET!(get("/api/v1/devices/hp-elitebook-x-g1a-14"), ctx({ slug: "hp-elitebook-x-g1a-14" }));
    expect(ok.status).toBe(200);
    expect((await ok.json()).data.evaluation.total).toBe(84.2);
    const missing = await api.device.GET!(get("/api/v1/devices/nope"), ctx({ slug: "nope" }));
    expect(missing.status).toBe(404);
    expect((await missing.json()).error.code).toBe("not_found");
  });

  test("GET /devices/{slug}/evidence and /frameworks/active and /health", async () => {
    const ev = await (await api.deviceEvidence.GET!(get("/x"), ctx({ slug: "hp-elitebook-x-g1a-14" }))).json();
    expect(ev.data).toHaveLength(3);
    const fw = await (await api.framework.GET!(get("/x"), ctx())).json();
    expect(fw.data).toMatchObject({ code: "NSF", version: "1.0" });
    const health = await (await api.health.GET!(get("/x"), ctx())).json();
    expect(health.data).toMatchObject({ ok: true, dbMode: "pglite-memory" });
  });
});

describe("validation", () => {
  test("compare needs 2–4 distinct devices", async () => {
    for (const slugs of [["a"], ["a", "b", "c", "d", "e"], ["a", "a"]]) {
      const res = await api.compare.POST!(json("/api/v1/compare", "POST", { slugs }), ctx());
      expect(res.status).toBe(400);
      expect((await res.json()).error.code).toBe("invalid_request");
    }
  });

  test("compare with an unknown device is a 400 with the device named", async () => {
    const res = await api.compare.POST!(json("/api/v1/compare", "POST", { slugs: ["hp-elitebook-x-g1a-14", "ghost"] }), ctx());
    expect(res.status).toBe(400);
    expect((await res.json()).error.message).toContain("ghost");
  });

  test("procurement rejects a quantity of 0", async () => {
    const body = { title: "T", organization: "O", orgType: "government", quantity: 0, budgetUsd: 1000, horizonYears: 3, requirements: {}, extendedWarranty: false };
    const res = await api.procurement.POST!(json("/api/v1/procurement/analyze", "POST", body), ctx());
    expect(res.status).toBe(400);
  });

  test("malformed JSON is a 400", async () => {
    const req = new Request("http://test/api/v1/compare", { method: "POST", headers: { "content-type": "application/json" }, body: "{" });
    expect((await api.compare.POST!(req, ctx())).status).toBe(400);
  });

  test("a verify code containing a percent sign is not_found, not a server error", async () => {
    const res = await api.verify.GET!(get("/x"), ctx({ code: "NS-%E0-BAD" }));
    expect(res.status).toBe(200);
    expect((await res.json()).data.state).toBe("not_found");
  });

  test("a procurement budget beyond the storable range is a 400, not a server error", async () => {
    const body = { title: "T", organization: "O", orgType: "government", quantity: 10, budgetUsd: 3_000_000_000, horizonYears: 3, requirements: {}, extendedWarranty: false };
    const res = await api.procurement.POST!(json("/api/v1/procurement/analyze", "POST", body), ctx());
    expect(res.status).toBe(400);
  });

  test("verifying a code that does not exist, in any case or spacing, is not_found", async () => {
    const res = await api.verify.GET!(get("/x"), ctx({ code: "  ns-0000-0000-zzzz " }));
    expect(res.status).toBe(200);
    expect((await res.json()).data.state).toBe("not_found");
  });
});

describe("write endpoints", () => {
  test("writes need a staff session (401 staff_session_required) and work with one", async () => {
    const body = { slug: "hp-elitebook-x-g1a-14" };
    const denied = await api.certificates.POST!(json("/api/v1/certificates", "POST", body), ctx());
    expect(denied.status).toBe(401);
    expect((await denied.json()).error).toMatchObject({ code: "staff_session_required", message: "Sign in to staff admin to do this." });
    const ok = await api.certificates.POST!(json("/api/v1/certificates", "POST", body, { cookie: await staffCookie() }), ctx());
    expect(ok.status).toBe(200);
    const cert = (await ok.json()).data;
    const verified = await (await api.verify.GET!(get("/x"), ctx({ code: cert.code }))).json();
    expect(verified.data.state).toBe("valid");
  });

  test("a cross-site Origin is refused with 403", async () => {
    const res = await api.certificates.POST!(
      json("/api/v1/certificates", "POST", { slug: "hp-elitebook-x-g1a-14" }, { cookie: await staffCookie(), origin: "https://evil.example" }),
      ctx(),
    );
    expect(res.status).toBe(403);
    expect((await res.json()).error.code).toBe("cross_site_request");
  });

  test("an account that must change its password gets 403 password_change_required", async () => {
    const { staff, cookie } = await addStaff(await getDb(), { username: `forced-${++n}` });
    await (await getDb()).update(staffUsers).set({ mustChangePassword: true }).where(eq(staffUsers.id, staff.id));
    const res = await api.certificates.POST!(json("/api/v1/certificates", "POST", { slug: "hp-elitebook-x-g1a-14" }, { cookie }), ctx());
    expect(res.status).toBe(403);
    expect((await res.json()).error.code).toBe("password_change_required");
  });

  test("a Basic device cannot be certified (409)", async () => {
    const res = await api.certificates.POST!(json("/api/v1/certificates", "POST", { slug: "apple-mac-mini-m4" }, { cookie: await staffCookie() }), ctx());
    expect(res.status).toBe(409);
    expect((await res.json()).error.code).toBe("not_certifiable");
  });

  test("PATCH evidence re-grades the device; verified without a verifier is a 400", async () => {
    const ev = (await (await api.deviceEvidence.GET!(get("/x"), ctx({ slug: "hp-elitebook-x-g1a-14" }))).json()).data;
    const bench = ev.find((e: { type: string }) => e.type === "npu_benchmark");
    const bad = await api.evidence.PATCH!(json(`/api/v1/evidence/${bench.id}`, "PATCH", { status: "verified" }, { cookie: await staffCookie() }), ctx({ id: bench.id }));
    expect(bad.status).toBe(400);
    const res = await api.evidence.PATCH!(json(`/api/v1/evidence/${bench.id}`, "PATCH", { status: "verified", verifiedBy: "lab" }, { cookie: await staffCookie() }), ctx({ id: bench.id }));
    expect(res.status).toBe(200);
    expect((await res.json()).data.reevaluation.evaluation.awardedGrade).toBe("gold");
  });

  test("POST /evaluations runs an evaluation that GET /evaluations/{id} returns", async () => {
    const run = await (await api.evaluations.POST!(json("/api/v1/evaluations", "POST", { slug: "dell-latitude-7455" }, { cookie: await staffCookie() }), ctx())).json();
    const id = run.data.evaluation.id;
    const got = await (await api.evaluation.GET!(get("/x"), ctx({ id }))).json();
    expect(got.data.deviceSlug).toBe("dell-latitude-7455");
  });

  test("recommendations and procurement return ranked results", async () => {
    const rec = await (await api.recommendations.POST!(json("/api/v1/recommendations", "POST", { orgType: "enterprise", fleetSize: 100, workloads: ["local_llm"], requirements: {} }), ctx())).json();
    expect(rec.data.ranked.length).toBeGreaterThan(0);
    const body = { title: "Refresh", organization: "Org", orgType: "enterprise", quantity: 20, budgetUsd: 60000, horizonYears: 4, requirements: {}, extendedWarranty: true };
    const proc = await (await api.procurement.POST!(json("/api/v1/procurement/analyze", "POST", body), ctx())).json();
    expect(proc.data.id).toBeTruthy();
    expect(proc.data.lines.length).toBeGreaterThan(0);
  });

  test("revoke then reset demo data", async () => {
    vi.stubEnv("ALLOW_DEMO_RESET", "1");
    const cookie = await staffCookie();
    const cert = (await (await api.certificates.POST!(json("/api/v1/certificates", "POST", { slug: "dell-latitude-7455" }, { cookie }), ctx())).json()).data;
    const rev = await api.revoke.POST!(json("/x", "POST", { reason: "Demo" }, { cookie }), ctx({ code: cert.code }));
    expect((await rev.json()).data.status).toBe("revoked");
    const reset = await api.reset.POST!(json("/api/v1/demo/reset", "POST", {}, { cookie }), ctx());
    expect(reset.status).toBe(200);
    const after = await (await api.verify.GET!(get("/x"), ctx({ code: cert.code }))).json();
    expect(after.data.state).toBe("not_found");
  });

  test("demo reset is refused unless ALLOW_DEMO_RESET=1", async () => {
    const res = await api.reset.POST!(json("/api/v1/demo/reset", "POST", {}, { cookie: await staffCookie() }), ctx());
    expect(res.status).toBe(403);
    expect((await res.json()).error.code).toBe("demo_reset_disabled");
  });
});
