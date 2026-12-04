import { getDb } from "@/server/db/client";
import { readJson, route } from "@/server/http";
import { revokeCertificate } from "@/server/services/certificates";
import { revokeBody } from "@/server/validation";

export const POST = route<{ code: string }>(
  async (req, { code }) => revokeCertificate(await getDb(), decodeURIComponent(code), (await readJson(req, revokeBody)).reason),
  { write: true },
);
