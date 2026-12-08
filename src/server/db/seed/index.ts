import { sql } from "drizzle-orm";
import { frameworkChecksum, NSF_1_0 } from "@/engine/frameworks/nsf-1.0";
import { EVIDENCE_TYPE_LABEL } from "@/engine/labels";
import { runEvaluation } from "../../services/evaluations";
import type { Db } from "../client";
import { activityLog, devices, deviceSpecs, evidence, frameworks, vendors } from "../schema";
import { SEED_DEVICES } from "./devices.data";
import { evidencePlanFor } from "./evidence.data";

const DEMO_TITLE = {
  security_attestation: "Demo evidence — security attestation (root of trust, secure boot)",
  npu_benchmark: "Demo evidence — independent NPU benchmark report",
} as const;

/** Load the framework, vendors, devices, specs and evidence, then evaluate every device. */
export async function seedDatabase(db: Db): Promise<{ devices: number; evaluations: number }> {
  await db.insert(frameworks).values({
    code: NSF_1_0.code,
    version: NSF_1_0.version,
    name: NSF_1_0.name,
    status: "active",
    definition: NSF_1_0,
    checksum: frameworkChecksum(NSF_1_0),
    publishedAt: new Date(),
  });
  await db.insert(activityLog).values({ kind: "framework", text: `${NSF_1_0.name} v${NSF_1_0.version} published (sample criteria)` });

  const vendorIds = new Map<string, string>();
  for (const d of SEED_DEVICES) {
    if (vendorIds.has(d.vendor.slug)) continue;
    const [v] = await db.insert(vendors).values(d.vendor).returning({ id: vendors.id });
    vendorIds.set(d.vendor.slug, v.id);
  }

  for (const d of SEED_DEVICES) {
    const [row] = await db
      .insert(devices)
      .values({
        slug: d.slug,
        vendorId: vendorIds.get(d.vendor.slug)!,
        name: d.name,
        model: d.model,
        category: d.category,
        releaseYear: d.releaseYear,
        os: d.os,
        config: d.config,
        priceUsd: d.priceUsd,
        priceDate: d.priceDate,
        priceSourceUrl: d.priceSourceUrl,
        priceNote: d.priceNote,
      })
      .returning({ id: devices.id });
    await db.insert(deviceSpecs).values({ ...d.spec, deviceId: row.id });

    const plan = evidencePlanFor(d.slug);
    const at = (s: { status: string }) => (s.status === "verified" ? new Date() : null);
    await db.insert(evidence).values([
      {
        deviceId: row.id,
        type: "spec_sheet",
        title: EVIDENCE_TYPE_LABEL.spec_sheet,
        issuer: d.vendor.name,
        url: d.spec.sourceUrls?.[0] ?? null,
        status: plan.spec_sheet.status,
        verifiedBy: plan.spec_sheet.verifiedBy,
        verifiedAt: at(plan.spec_sheet),
        demo: false,
      },
      ...(["security_attestation", "npu_benchmark"] as const).map((type) => ({
        deviceId: row.id,
        type,
        title: DEMO_TITLE[type],
        issuer: "Demo laboratory",
        url: null,
        status: plan[type].status,
        verifiedBy: plan[type].verifiedBy,
        verifiedAt: at(plan[type]),
        demo: true,
        notes: plan[type].status === "rejected" ? "Demo: test methodology not accepted; resubmission requested." : null,
      })),
    ]);
  }

  for (const d of SEED_DEVICES) await runEvaluation(db, d.slug);
  await db.insert(activityLog).values({ kind: "seed", text: `Device catalogue loaded: ${SEED_DEVICES.length} AI devices with sourced specifications` });

  return { devices: SEED_DEVICES.length, evaluations: SEED_DEVICES.length };
}

const ALL_TABLES = [
  "activity_log",
  "report_log",
  "recommendation_runs",
  "procurement_requests",
  "certificate_events",
  "certificates",
  "dimension_scores",
  "evaluations",
  "evidence",
  "device_specs",
  "devices",
  "vendors",
  "frameworks",
];

/** Wipe every table and reload the seed, so each live demo starts from the same state. */
export async function resetDemoData(db: Db): Promise<void> {
  await db.execute(sql.raw(`TRUNCATE TABLE ${ALL_TABLES.join(", ")} CASCADE`));
  await seedDatabase(db);
}
