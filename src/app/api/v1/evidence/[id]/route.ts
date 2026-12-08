import { z } from "zod";
import { getDb } from "@/server/db/client";
import { NotFoundError } from "@/server/errors";
import { readJson, route } from "@/server/http";
import { updateEvidence } from "@/server/services/evidence";
import { evidencePatchBody } from "@/server/validation";

export const PATCH = route<{ id: string }>(
  async (req, { id }, staff) => {
    const patch = await readJson(req, evidencePatchBody);
    if (!z.uuid().safeParse(id).success) throw new NotFoundError(`Evidence ${id} was not found.`);
    return updateEvidence(await getDb(), id, patch, staff!.id);
  },
  { staff: true },
);
