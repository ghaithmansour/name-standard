import { getDb } from "@/server/db/client";
import { NotFoundError, ValidationError } from "@/server/errors";
import { ApiError, route } from "@/server/http";
import { updateDevice } from "@/server/services/catalogue";
import { getDevice } from "@/server/services/devices";
import { deviceInputSchema } from "@/server/validation";

export const GET = route<{ slug: string }>(async (_req, { slug }) => {
  const device = await getDevice(await getDb(), slug);
  if (!device) throw new NotFoundError(`Device ${slug} was not found.`);
  return device;
});

export const PATCH = route<{ slug: string }>(
  async (req, { slug }, staff) => {
    let raw: unknown;
    try {
      raw = await req.json();
    } catch {
      throw new ApiError(400, "invalid_request", "The request body is not valid JSON.");
    }
    if (raw && typeof raw === "object" && "slug" in raw) throw new ValidationError("The address of a device can't be changed.");
    return updateDevice(await getDb(), staff!, slug, deviceInputSchema.parse(raw));
  },
  { staff: true },
);
