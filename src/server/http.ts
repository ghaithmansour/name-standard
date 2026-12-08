import { connection } from "next/server";
import { z } from "zod";
import { CompareError } from "@/engine/compare";
import { readSessionToken, sameOrigin } from "./auth/cookies";
import { getStaffBySession, type Staff } from "./auth/staff";
import { getDb } from "./db/client";
import { ConfirmReplaceError, DraftExistsError, NotCertifiableError, NotFoundError, ValidationError } from "./errors";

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
  if (err instanceof ConfirmReplaceError) return Response.json(errorBody("confirm_replace", err.message, err.details), { status: 409 });
  if (err instanceof DraftExistsError) return Response.json(errorBody("draft_exists", err.message), { status: 409 });
  if (err instanceof NotCertifiableError) return Response.json(errorBody("not_certifiable", err.message), { status: 409 });
  console.error("[api] unhandled error", err);
  return Response.json(errorBody("internal", "Something went wrong on the server. Try again, and check the server log if it persists."), { status: 500 });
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

export interface RouteOptions {
  /** Require a signed-in staff session (implies the Origin check). */
  staff?: boolean;
  /** Let an account that must change its password through (password change and sign-out only). */
  allowPasswordChange?: boolean;
  /** Check Origin without requiring a session (sign-in). */
  sameOrigin?: boolean;
}

/**
 * Wrap a route handler: waits for a real request (no build-time prerender of DB routes),
 * enforces the staff session and Origin check where asked, returns `{ data }` on success and
 * a uniform `{ error: { code, message, details? } }` envelope on failure.
 */
export function route<P extends Record<string, string> = Record<string, string>>(
  fn: (req: Request, params: P, staff: Staff | null) => Promise<unknown>,
  opts: RouteOptions = {},
) {
  return async (req: Request, ctx: { params: Promise<P> }): Promise<Response> => {
    // Defer to request time inside Next.js, so DB routes are never prerendered at build time.
    // Outside the try: during prerendering Next ends the render by rejecting this promise, and
    // that signal must reach Next rather than become an error response. Outside a Next request
    // scope (unit tests, scripts) there is nothing to defer.
    if (process.env.NEXT_RUNTIME) await connection();
    try {
      let staff: Staff | null = null;
      if (opts.staff || opts.sameOrigin) {
        if (!sameOrigin(req)) throw new ApiError(403, "cross_site_request", "This request came from another site, so it was refused. Use the staff admin pages on this site.");
      }
      if (opts.staff) {
        staff = await getStaffBySession(await getDb(), readSessionToken(req));
        if (!staff) throw new ApiError(401, "staff_session_required", "Sign in to staff admin to do this.");
        if (staff.mustChangePassword && !opts.allowPasswordChange) {
          throw new ApiError(403, "password_change_required", "Change your temporary password before doing anything else.");
        }
      }
      const params = ctx?.params ? await ctx.params : ({} as P);
      const data = await fn(req, params, staff);
      return data instanceof Response ? data : Response.json({ data });
    } catch (err) {
      return errorResponse(err);
    }
  };
}
