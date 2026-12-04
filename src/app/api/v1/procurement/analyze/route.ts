import { getDb } from "@/server/db/client";
import { readJson, route } from "@/server/http";
import { analyzeProcurementRequest } from "@/server/services/analysis";
import { procurementBody } from "@/server/validation";

export const POST = route(async (req) => analyzeProcurementRequest(await getDb(), await readJson(req, procurementBody)));
