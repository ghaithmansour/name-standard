import { getDb } from "@/server/db/client";
import { NotFoundError } from "@/server/errors";
import { readJson, route } from "@/server/http";
import { addEvidence } from "@/server/services/catalogue";
import { getDevice } from "@/server/services/devices";
import { evidenceInputSchema } from "@/server/validation";

export const GET = route<{ slug: string }>(async (_req, { slug }) => {
  const device = await getDevice(await getDb(), slug);
  if (!device) throw new NotFoundError(`Device ${slug} was not found.`);
  return device.evidence;
});

export const POST = route<{ slug: string }>(
  async (req, { slug }, staff) => addEvidence(await getDb(), staff!, slug, await readJson(req, evidenceInputSchema)),
  { staff: true },
);
