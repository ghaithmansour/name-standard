import { getDb } from "@/server/db/client";
import { resetDemoData } from "@/server/db/seed";
import { route } from "@/server/http";

export const POST = route(
  async () => {
    await resetDemoData(await getDb());
    return { reset: true };
  },
  { write: true },
);
