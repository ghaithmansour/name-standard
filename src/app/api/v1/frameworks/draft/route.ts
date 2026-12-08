import { getDb } from "@/server/db/client";
import { route, readJson } from "@/server/http";
import { createDraft, discardDraft, saveDraft } from "@/server/services/criteria";
import { saveDraftBody } from "@/server/validation";
import type { FrameworkDefinition } from "@/engine/types";

export const POST = route(async (_req, _p, staff) => createDraft(await getDb(), staff!), { staff: true });

export const PUT = route(
  async (req, _p, staff) => {
    const { definition } = await readJson(req, saveDraftBody);
    return saveDraft(await getDb(), staff!, definition as unknown as FrameworkDefinition);
  },
  { staff: true },
);

export const DELETE = route(
  async (_req, _p, staff) => {
    await discardDraft(await getDb(), staff!);
    return { discarded: true };
  },
  { staff: true },
);
