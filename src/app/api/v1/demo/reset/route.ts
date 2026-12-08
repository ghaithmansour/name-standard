import { getDb } from "@/server/db/client";
import { resetDemoData } from "@/server/db/seed";
import { ApiError, route } from "@/server/http";

export const POST = route(
  async () => {
    if (process.env.ALLOW_DEMO_RESET !== "1") {
      throw new ApiError(403, "demo_reset_disabled", "Demo reset is switched off on this server. Set ALLOW_DEMO_RESET=1 to allow it.");
    }
    await resetDemoData(await getDb());
    return { reset: true };
  },
  { staff: true },
);
