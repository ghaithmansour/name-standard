import { getDb } from "@/server/db/client";
import { readJson, route } from "@/server/http";
import { issueCertificate } from "@/server/services/certificates";
import { slugBody } from "@/server/validation";

export const POST = route(async (req) => issueCertificate(await getDb(), (await readJson(req, slugBody)).slug), { staff: true });
