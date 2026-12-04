import { getDb } from "@/server/db/client";
import { readQuery, route } from "@/server/http";
import { listDevices } from "@/server/services/devices";
import { deviceListQuery } from "@/server/validation";

export const GET = route(async (req) => listDevices(await getDb(), readQuery(req, deviceListQuery)));
