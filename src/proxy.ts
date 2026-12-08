import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_NAME } from "@/server/auth/policy";

/**
 * Staff admin gate. Passes the path to pages (for the sign-in return link) and sends visitors
 * without a session cookie to sign in. Pages still check the session itself.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname !== "/admin/login" && !request.cookies.has(COOKIE_NAME)) {
    const url = new URL("/admin/login", request.url);
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", pathname);
  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: ["/admin/:path*"],
};
