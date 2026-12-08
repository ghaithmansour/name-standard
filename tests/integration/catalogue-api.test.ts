import { beforeAll, describe, expect, test } from "vitest";

process.env.PGLITE_DIR = "memory";
delete process.env.DATABASE_URL;

import { getDb } from "@/server/db/client";
import { addStaff } from "../fixtures/staff";
import { deviceInput } from "../fixtures/device-input";

type Handler = (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
const ctx = (params: Record<string, string> = {}) => ({ params: Promise.resolve(params) });
const call = (url: string, method: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`http://test${url}`, { method, headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });

let devices: Record<string, Handler>;
let one: Record<string, Handler>;
let archive: Record<string, Handler>;
let evidenceRoute: Record<string, Handler>;
let cookie: string;

beforeAll(async () => {
  devices = (await import("@/app/api/v1/devices/route")) as unknown as typeof devices;
  one = (await import("@/app/api/v1/devices/[slug]/route")) as unknown as typeof one;
  archive = (await import("@/app/api/v1/devices/[slug]/archive/route")) as unknown as typeof archive;
  evidenceRoute = (await import("@/app/api/v1/devices/[slug]/evidence/route")) as unknown as typeof evidenceRoute;
  cookie = (await addStaff(await getDb(), { username: "api-writer" })).cookie;
});

describe("catalogue routes", () => {
  test("every write needs a session", async () => {
    const body = { slug: "api-dev", ...deviceInput() };
    expect((await devices.POST(call("/api/v1/devices", "POST", body), ctx())).status).toBe(401);
    expect((await one.PATCH(call("/api/v1/devices/x", "PATCH", deviceInput()), ctx({ slug: "x" }))).status).toBe(401);
    expect((await archive.POST(call("/api/v1/devices/x/archive", "POST", { archived: true }), ctx({ slug: "x" }))).status).toBe(401);
    expect((await evidenceRoute.POST(call("/api/v1/devices/x/evidence", "POST", { type: "spec_sheet" }), ctx({ slug: "x" }))).status).toBe(401);
  });

  test("create, patch, archive and add evidence work with a session", async () => {
    const h = { cookie };
    const created = await devices.POST(call("/api/v1/devices", "POST", { slug: "api-dev", ...deviceInput({ name: "Api Dev" }) }, h), ctx());
    expect(created.status).toBe(200);
    expect((await created.json()).data.slug).toBe("api-dev");

    const patched = await one.PATCH(call("/api/v1/devices/api-dev", "PATCH", deviceInput({ name: "Api Dev", priceUsd: 1 }), h), ctx({ slug: "api-dev" }));
    expect(patched.status).toBe(200);
    expect((await patched.json()).data.scoredChange).toBe(false);

    const arch = await archive.POST(call("/api/v1/devices/api-dev/archive", "POST", { archived: true }, h), ctx({ slug: "api-dev" }));
    expect(arch.status).toBe(200);

    const ev = await evidenceRoute.POST(call("/api/v1/devices/api-dev/evidence", "POST", { type: "security_attestation" }, h), ctx({ slug: "api-dev" }));
    expect(ev.status).toBe(200);
    expect((await ev.json()).data.evidence.status).toBe("submitted");
  });

  test("a PATCH with a slug is a 400", async () => {
    const res = await one.PATCH(call("/api/v1/devices/api-dev", "PATCH", { slug: "other", ...deviceInput() }, { cookie }), ctx({ slug: "api-dev" }));
    expect(res.status).toBe(400);
    expect((await res.json()).error.message).toBe("The address of a device can't be changed.");
  });

  test("invalid input is a 400", async () => {
    const res = await devices.POST(call("/api/v1/devices", "POST", { slug: "Bad Slug", ...deviceInput() }, { cookie }), ctx());
    expect(res.status).toBe(400);
  });
});
