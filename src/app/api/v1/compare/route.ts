import { getDb } from "@/server/db/client";
import { readJson, route } from "@/server/http";
import { compareBySlugs } from "@/server/services/analysis";
import { compareBody } from "@/server/validation";

export const POST = route(async (req) => {
  const { slugs, baselineSlug } = await readJson(req, compareBody);
  return compareBySlugs(await getDb(), slugs, baselineSlug);
});
