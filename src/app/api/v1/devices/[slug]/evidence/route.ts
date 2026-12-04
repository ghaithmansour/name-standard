import { getDb } from "@/server/db/client";
import { NotFoundError } from "@/server/errors";
import { route } from "@/server/http";
import { getDevice } from "@/server/services/devices";

export const GET = route<{ slug: string }>(async (_req, { slug }) => {
  const device = await getDevice(await getDb(), slug);
  if (!device) throw new NotFoundError(`Device ${slug} was not found.`);
  return device.evidence;
});
