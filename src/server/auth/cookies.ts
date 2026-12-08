import { COOKIE_NAME, SESSION_MAX_MS } from "./policy";

const attributes = () => `HttpOnly; Path=/; SameSite=Lax${process.env.NODE_ENV === "production" ? "; Secure" : ""}`;

export function sessionCookie(token: string): string {
  return `${COOKIE_NAME}=${token}; ${attributes()}; Max-Age=${SESSION_MAX_MS / 1000}`;
}

export function clearedSessionCookie(): string {
  return `${COOKIE_NAME}=; ${attributes()}; Max-Age=0`;
}

export function readSessionToken(req: Request): string | undefined {
  const header = req.headers.get("cookie");
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq > 0 && part.slice(0, eq).trim() === COOKIE_NAME) return part.slice(eq + 1).trim() || undefined;
  }
  return undefined;
}

/** True when the request carries no Origin, or its Origin host is this site's host. */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  let host: string;
  try {
    host = new URL(origin).host;
  } catch {
    return false;
  }
  const allowed = [new URL(req.url).host, req.headers.get("x-forwarded-host"), req.headers.get("host")];
  return allowed.some((h) => h !== null && h === host);
}
