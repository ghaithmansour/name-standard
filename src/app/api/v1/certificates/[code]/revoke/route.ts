import { getDb } from "@/server/db/client";
import { readJson, route } from "@/server/http";
import { revokeCertificate } from "@/server/services/certificates";
import { revokeBody } from "@/server/validation";

export const POST = route<{ code: string }>(
  async (req, { code }, staff) => revokeCertificate(await getDb(), code, (await readJson(req, revokeBody)).reason, staff!.id),
  { staff: true },
);
