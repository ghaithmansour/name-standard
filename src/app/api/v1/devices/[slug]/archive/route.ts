import { getDb } from "@/server/db/client";
import { readJson, route } from "@/server/http";
import { setDeviceArchived } from "@/server/services/catalogue";
import { archiveBody } from "@/server/validation";

export const POST = route<{ slug: string }>(
  async (req, { slug }, staff) => {
    const { archived } = await readJson(req, archiveBody);
    await setDeviceArchived(await getDb(), staff!, slug, archived);
    return { slug, archived };
  },
  { staff: true },
);
