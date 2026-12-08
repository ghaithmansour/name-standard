import { getDb } from "@/server/db/client";
import { readJson, route } from "@/server/http";
import { issueCertificate } from "@/server/services/certificates";
import { certificateBody } from "@/server/validation";

export const POST = route(
  async (req, _params, staff) => {
    const { slug, replace } = await readJson(req, certificateBody);
    return issueCertificate(await getDb(), slug, { actorId: staff!.id, replace });
  },
  { staff: true },
);
