import { getDb } from "@/server/db/client";
import { route } from "@/server/http";
import { getCertificateHistory, verifyCertificateByCode } from "@/server/services/certificates";

export const GET = route<{ code: string }>(async (_req, { code }) => {
  const db = await getDb();
  const result = await verifyCertificateByCode(db, decodeURIComponent(code));
  return { ...result, history: result.certificate ? await getCertificateHistory(db, result.certificate.code) : [] };
});
