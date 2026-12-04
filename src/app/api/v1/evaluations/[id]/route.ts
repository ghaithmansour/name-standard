import { z } from "zod";
import { getDb } from "@/server/db/client";
import { NotFoundError } from "@/server/errors";
import { route } from "@/server/http";
import { getEvaluation } from "@/server/services/evaluations";

export const GET = route<{ id: string }>(async (_req, { id }) => {
  if (!z.uuid().safeParse(id).success) throw new NotFoundError(`Evaluation ${id} was not found.`);
  const evaluation = await getEvaluation(await getDb(), id);
  if (!evaluation) throw new NotFoundError(`Evaluation ${id} was not found.`);
  return evaluation;
});
