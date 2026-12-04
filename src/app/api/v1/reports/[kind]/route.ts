import { z } from "zod";
import { getDb } from "@/server/db/client";
import { NotFoundError } from "@/server/errors";
import { readQuery, route } from "@/server/http";
import { renderCertificate, renderComparisonReport, renderEvaluationReport, renderProcurementReport } from "@/server/reports/render";

const slugsParam = z
  .string()
  .transform((s) => s.split(",").map((x) => x.trim()).filter(Boolean))
  .pipe(z.array(z.string()).min(2).max(4));

export const GET = route<{ kind: string }>(async (req, { kind }) => {
  const db = await getDb();
  let out: { pdf: Buffer; filename: string };
  switch (kind) {
    case "evaluation":
      out = await renderEvaluationReport(db, readQuery(req, z.object({ slug: z.string().min(1) })).slug);
      break;
    case "comparison":
      out = await renderComparisonReport(db, readQuery(req, z.object({ slugs: slugsParam })).slugs);
      break;
    case "procurement": {
      const { id } = readQuery(req, z.object({ id: z.string() }));
      if (!z.uuid().safeParse(id).success) throw new NotFoundError(`Procurement analysis ${id} was not found.`);
      out = await renderProcurementReport(db, id);
      break;
    }
    case "certificate":
      out = await renderCertificate(db, readQuery(req, z.object({ code: z.string().min(1) })).code);
      break;
    default:
      throw new NotFoundError(`There is no "${kind}" report. Use evaluation, comparison, procurement or certificate.`);
  }
  return new Response(new Uint8Array(out.pdf), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="${out.filename}"`,
      "cache-control": "no-store",
    },
  });
});
