import { clearedSessionCookie, readSessionToken } from "@/server/auth/cookies";
import { signOut } from "@/server/auth/staff";
import { getDb } from "@/server/db/client";
import { route } from "@/server/http";

export const POST = route(
  async (req) => {
    const token = readSessionToken(req);
    if (token) await signOut(await getDb(), token);
    return Response.json({ data: { signedOut: true } }, { headers: { "set-cookie": clearedSessionCookie() } });
  },
  { staff: true, allowPasswordChange: true },
);
