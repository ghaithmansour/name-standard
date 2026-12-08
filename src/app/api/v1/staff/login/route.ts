import { sessionCookie } from "@/server/auth/cookies";
import { SIGN_IN_ERROR } from "@/server/auth/policy";
import { signIn } from "@/server/auth/staff";
import { getDb } from "@/server/db/client";
import { ApiError, readJson, route } from "@/server/http";
import { loginBody } from "@/server/validation";

export const POST = route(
  async (req) => {
    const { username, password } = await readJson(req, loginBody);
    const result = await signIn(await getDb(), username, password);
    if (!result) throw new ApiError(401, "sign_in_failed", SIGN_IN_ERROR);
    return Response.json(
      { data: { mustChangePassword: result.staff.mustChangePassword } },
      { headers: { "set-cookie": sessionCookie(result.token) } },
    );
  },
  { sameOrigin: true },
);
