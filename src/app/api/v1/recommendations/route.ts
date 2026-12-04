import { getDb } from "@/server/db/client";
import { readJson, route } from "@/server/http";
import { recommendForProfile } from "@/server/services/analysis";
import { profileBody } from "@/server/validation";

export const POST = route(async (req) => recommendForProfile(await getDb(), await readJson(req, profileBody)));
