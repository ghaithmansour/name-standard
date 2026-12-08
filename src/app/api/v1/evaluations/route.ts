import { getDb } from "@/server/db/client";
import { readJson, route } from "@/server/http";
import { runEvaluation } from "@/server/services/evaluations";
import { slugBody } from "@/server/validation";

export const POST = route(async (req, _params, staff) => runEvaluation(await getDb(), (await readJson(req, slugBody)).slug, { actorId: staff!.id }), { staff: true });
