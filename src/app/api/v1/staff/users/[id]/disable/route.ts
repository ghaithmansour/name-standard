import { z } from "zod";
import { setStaffDisabled } from "@/server/auth/staff";
import { getDb } from "@/server/db/client";
import { NotFoundError } from "@/server/errors";
import { readJson, route } from "@/server/http";
import { disableBody } from "@/server/validation";

export const POST = route<{ id: string }>(
  async (req, { id }, staff) => {
    const { disabled } = await readJson(req, disableBody);
    if (!z.uuid().safeParse(id).success) throw new NotFoundError("That staff account no longer exists.");
    await setStaffDisabled(await getDb(), staff!, id, disabled);
    return { disabled };
  },
  { staff: true },
);
