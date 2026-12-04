import { getDb } from "@/server/db/client";
import { readJson, route } from "@/server/http";
import { runEvaluation } from "@/server/services/evaluations";
import { slugBody } from "@/server/validation";

export const POST = route(async (req) => runEvaluation(await getDb(), (await readJson(req, slugBody)).slug), { write: true });
