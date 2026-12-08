import { createStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db/client";
import { readJson, route } from "@/server/http";
import { staffCreateBody } from "@/server/validation";

export const POST = route(async (req, _params, staff) => createStaff(await getDb(), staff, await readJson(req, staffCreateBody)), { staff: true });
