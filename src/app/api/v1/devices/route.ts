import { getDb } from "@/server/db/client";
import { readJson, readQuery, route } from "@/server/http";
import { createDevice } from "@/server/services/catalogue";
import { listDevices } from "@/server/services/devices";
import { deviceCreateBody, deviceListQuery } from "@/server/validation";

export const GET = route(async (req) => listDevices(await getDb(), readQuery(req, deviceListQuery)));

export const POST = route(
  async (req, _params, staff) => createDevice(await getDb(), staff!, await readJson(req, deviceCreateBody)),
  { staff: true },
);
