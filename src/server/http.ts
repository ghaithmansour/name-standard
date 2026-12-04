import { timingSafeEqual } from "node:crypto";
import { connection } from "next/server";
import { z } from "zod";
import { CompareError } from "@/engine/compare";
import { NotCertifiableError, NotFoundError, ValidationError } from "./errors";

/** An error with an explicit HTTP status and machine-readable code. */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const errorBody = (code: string, message: string, details?: unknown) => ({ error: { code, message, ...(details ? { details } : {}) } });

export function errorResponse(err: unknown): Response {
  if (err instanceof ApiError) return Response.json(errorBody(err.code, err.message, err.details), { status: err.status });
  if (err instanceof z.ZodError) {
    const details = err.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
    return Response.json(errorBody("invalid_request", details.map((d) => (d.path ? `${d.path}: ${d.message}` : d.message)).join("; "), details), { status: 400 });
  }
  if (err instanceof CompareError || err instanceof ValidationError || err instanceof RangeError) {
    return Response.json(errorBody("invalid_request", err.message), { status: 400 });
  }
  if (err instanceof NotFoundError) return Response.json(errorBody("not_found", err.message), { status: 404 });
  if (err instanceof NotCertifiableError) return Response.json(errorBody("not_certifiable", err.message), { status: 409 });
  console.error("[api] unhandled error", err);
  return Response.json(errorBody("internal", "Something went wrong on the server. Try again, and check the server log if it persists."), { status: 500 });
}

function passcodeMatches(given: string | null, expected: string): boolean {
  if (given === null) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** When DEMO_PASSCODE is set, write requests must send it in the x-demo-passcode header. */
export function requirePasscode(req: Request) {
  const expected = process.env.DEMO_PASSCODE;
  if (!expected) return;
  if (!passcodeMatches(req.headers.get("x-demo-passcode"), expected)) {
    throw new ApiError(401, "passcode_required", "This action changes demo data. Enter the demo passcode to continue.");
  }
}

export async function readJson<T extends z.ZodType>(req: Request, schema: T): Promise<z.infer<T>> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new ApiError(400, "invalid_request", "The request body is not valid JSON.");
  }
  return schema.parse(body);
}

export function readQuery<T extends z.ZodType>(req: Request, schema: T): z.infer<T> {
  const params = Object.fromEntries(new URL(req.url).searchParams.entries());
  return schema.parse(params);
}

/**
 * Wrap a route handler: waits for a real request (no build-time prerender of DB routes),
 * enforces the demo passcode on writes, returns `{ data }` on success and a uniform
 * `{ error: { code, message, details? } }` envelope on failure.
 */
export function route<P extends Record<string, string> = Record<string, string>>(
  fn: (req: Request, params: P) => Promise<unknown>,
  opts: { write?: boolean } = {},
) {
  return async (req: Request, ctx: { params: Promise<P> }): Promise<Response> => {
    // Defer to request time inside Next.js, so DB routes are never prerendered at build time.
    // Outside the try: during prerendering Next ends the render by rejecting this promise, and
    // that signal must reach Next rather than become an error response. Outside a Next request
    // scope (unit tests, scripts) there is nothing to defer.
    if (process.env.NEXT_RUNTIME) await connection();
    try {
      if (opts.write) requirePasscode(req);
      const params = ctx?.params ? await ctx.params : ({} as P);
      const data = await fn(req, params);
      return data instanceof Response ? data : Response.json({ data });
    } catch (err) {
      return errorResponse(err);
    }
  };
}
