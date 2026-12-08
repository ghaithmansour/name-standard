import { getDb } from "@/server/db/client";
import { route, readJson } from "@/server/http";
import { publishDraft } from "@/server/services/criteria";
import { publishBody } from "@/server/validation";

export const POST = route(
  async (req, _p, staff) => {
    const { confirmVersion } = await readJson(req, publishBody);
    return publishDraft(await getDb(), staff!, confirmVersion);
  },
  { staff: true },
);
