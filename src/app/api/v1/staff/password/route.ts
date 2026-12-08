import { sessionCookie } from "@/server/auth/cookies";
import { changeOwnPassword } from "@/server/auth/staff";
import { getDb } from "@/server/db/client";
import { readJson, route } from "@/server/http";
import { passwordChangeBody } from "@/server/validation";

export const POST = route(
  async (req, _params, staff) => {
    const { current, next } = await readJson(req, passwordChangeBody);
    const { token } = await changeOwnPassword(await getDb(), staff!, current, next);
    return Response.json({ data: { changed: true } }, { headers: { "set-cookie": sessionCookie(token) } });
  },
  { staff: true, allowPasswordChange: true },
);
