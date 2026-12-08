import { z } from "zod";
import { resetStaffPassword } from "@/server/auth/staff";
import { getDb } from "@/server/db/client";
import { NotFoundError } from "@/server/errors";
import { readJson, route } from "@/server/http";
import { tempPasswordBody } from "@/server/validation";

export const POST = route<{ id: string }>(
  async (req, { id }, staff) => {
    const { temporaryPassword } = await readJson(req, tempPasswordBody);
    if (!z.uuid().safeParse(id).success) throw new NotFoundError("That staff account no longer exists.");
    await resetStaffPassword(await getDb(), staff!, id, temporaryPassword);
    return { reset: true };
  },
  { staff: true },
);
