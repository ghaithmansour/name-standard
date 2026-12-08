import { beforeAll, describe, expect, test } from "vitest";

process.env.PGLITE_DIR = "memory";
delete process.env.DATABASE_URL;

import { getDb } from "@/server/db/client";
import { addStaff } from "../fixtures/staff";

type Handler = (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
const ctx = { params: Promise.resolve({}) };
const call = (method: string, url: string, cookie?: string, body?: unknown) =>
  new Request(`http://test${url}`, {
    method,
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

let draft: Record<"POST" | "PUT" | "DELETE", Handler>;
let publish: { POST: Handler };
beforeAll(async () => {
  draft = (await import("@/app/api/v1/frameworks/draft/route")) as unknown as typeof draft;
  publish = (await import("@/app/api/v1/frameworks/draft/publish/route")) as unknown as typeof publish;
});

describe("criteria routes", () => {
  test("every route needs a staff session", async () => {
    expect((await draft.POST(call("POST", "/api/v1/frameworks/draft"), ctx)).status).toBe(401);
    expect((await draft.PUT(call("PUT", "/api/v1/frameworks/draft", undefined, {}), ctx)).status).toBe(401);
    expect((await draft.DELETE(call("DELETE", "/api/v1/frameworks/draft"), ctx)).status).toBe(401);
    expect((await publish.POST(call("POST", "/api/v1/frameworks/draft/publish", undefined, { confirmVersion: "1.1" }), ctx)).status).toBe(401);
  });

  test("create, save, discard and publish return their shapes", async () => {
    const { cookie } = await addStaff(await getDb(), { username: "criteria-api" });
    const created = await draft.POST(call("POST", "/api/v1/frameworks/draft", cookie), ctx);
    expect(created.status).toBe(200);
    const { definition } = (await created.json()).data;
    expect(definition.version).toBe("1.1");

    const second = await draft.POST(call("POST", "/api/v1/frameworks/draft", cookie), ctx);
    expect(second.status).toBe(409);
    expect((await second.json()).error).toEqual({ code: "draft_exists", message: "A draft already exists. Open it or discard it first." });

    const bad = await draft.PUT(call("PUT", "/api/v1/frameworks/draft", cookie, { definition: { code: "NSF" } }), ctx);
    expect(bad.status).toBe(400);

    const saved = await draft.PUT(call("PUT", "/api/v1/frameworks/draft", cookie, { definition: { ...definition, name: "" } }), ctx);
    expect(saved.status).toBe(200);
    expect((await saved.json()).data.issues.length).toBe(1);

    const refused = await publish.POST(call("POST", "/api/v1/frameworks/draft/publish", cookie, { confirmVersion: "1.1" }), ctx);
    expect(refused.status).toBe(400);

    await draft.PUT(call("PUT", "/api/v1/frameworks/draft", cookie, { definition }), ctx);
    const wrong = await publish.POST(call("POST", "/api/v1/frameworks/draft/publish", cookie, { confirmVersion: "9" }), ctx);
    expect(wrong.status).toBe(400);
    const ok = await publish.POST(call("POST", "/api/v1/frameworks/draft/publish", cookie, { confirmVersion: "1.1" }), ctx);
    expect(ok.status).toBe(200);
    const data = (await ok.json()).data;
    expect(data.version).toBe("1.1");
    expect(data.reevaluated).toBeGreaterThan(0);
    expect(data.counts).toEqual({ up: 0, down: 0, same: data.reevaluated });

    const none = await draft.DELETE(call("DELETE", "/api/v1/frameworks/draft", cookie), ctx);
    expect(none.status).toBe(404);
    expect((await draft.POST(call("POST", "/api/v1/frameworks/draft", cookie), ctx)).status).toBe(200);
    expect((await draft.DELETE(call("DELETE", "/api/v1/frameworks/draft", cookie), ctx)).status).toBe(200);
  });
});
