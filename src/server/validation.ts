import { z } from "zod";

/** Request schemas for /api/v1. They mirror the engine input types. */

export const gradeSchema = z.enum(["platinum", "gold", "silver", "standard", "basic"]);
export const categorySchema = z.enum(["ai_laptop", "ai_workstation", "ai_desktop", "ai_2in1"]);
export const orgTypeSchema = z.enum(["government", "enterprise", "education", "healthcare"]);
export const workloadSchema = z.enum(["productivity_ai", "local_llm", "data_science", "creative", "field_mobile", "secure_operations"]);
const slug = z.string().trim().min(1).max(120);

export const deviceListQuery = z.object({
  category: categorySchema.optional(),
  grade: gradeSchema.optional(),
  q: z.string().max(100).optional(),
});

export const slugBody = z.object({ slug });

export const certificateBody = slugBody.extend({ replace: z.string().trim().max(40).optional() });

export const compareBody = z.object({
  slugs: z
    .array(slug)
    .min(2, "Choose at least 2 devices to compare.")
    .max(4, "Compare at most 4 devices at a time.")
    .refine((s) => new Set(s).size === s.length, "Each device can only be compared once."),
  baselineSlug: slug.optional(),
});

export const requirementsSchema = z
  .object({
    os: z.array(z.enum(["windows", "macos"])).min(1).optional(),
    categories: z.array(categorySchema).min(1).optional(),
    copilotPlus: z.boolean().optional(),
    minRamGb: z.number().int().positive().max(1024).optional(),
    maxWeightKg: z.number().positive().max(20).optional(),
    minNpuTops: z.number().min(0).max(1000).optional(),
  })
  .default({});

export const profileBody = z.object({
  orgType: orgTypeSchema,
  fleetSize: z.number().int().min(1).max(1_000_000),
  workloads: z.array(workloadSchema).max(6).default([]),
  requirements: requirementsSchema,
  maxUnitPriceUsd: z.number().int().min(1).max(1_000_000).optional(),
  minGrade: gradeSchema.optional(),
});

export const procurementBody = z.object({
  title: z.string().trim().min(1).max(200),
  organization: z.string().trim().min(1).max(200),
  orgType: orgTypeSchema,
  quantity: z.number().int().min(1, "Quantity must be at least 1.").max(100_000),
  budgetUsd: z.number().int().min(1).max(2_147_483_647, "Budget must be at most US$2,147,483,647."),
  horizonYears: z.number().int().min(1).max(6),
  minGrade: gradeSchema.optional(),
  requirements: requirementsSchema,
  extendedWarranty: z.boolean().default(true),
  assumptions: z
    .object({
      energyPriceUsdPerKwh: z.number().min(0).max(5),
      usageHoursPerYear: z.number().int().min(0).max(8760),
      extendedWarrantyPctPerYear: z.number().min(0).max(50),
    })
    .partial()
    .optional(),
});

export const evidencePatchBody = z
  .object({
    status: z.enum(["submitted", "pending", "verified", "rejected"]),
    verifiedBy: z.enum(["manufacturer", "lab", "name_standard"]).optional(),
  })
  .refine((b) => b.status !== "verified" || b.verifiedBy !== undefined, {
    message: "Say who verified the evidence: manufacturer, lab or name_standard.",
    path: ["verifiedBy"],
  });

export const revokeBody = z.object({ reason: z.string().trim().min(1).max(300) });

export const loginBody = z.object({ username: z.string().min(1).max(200), password: z.string().min(1).max(500) });
export const passwordChangeBody = z.object({ current: z.string().min(1).max(500), next: z.string().min(1).max(500) });
export const staffCreateBody = z.object({
  username: z.string().min(1).max(200),
  displayName: z.string().min(1).max(200),
  temporaryPassword: z.string().min(1).max(500),
});
export const tempPasswordBody = z.object({ temporaryPassword: z.string().min(1).max(500) });
export const disableBody = z.object({ disabled: z.boolean() });

/**
 * Structure only: the right shapes and types. The meaning of a framework (field names, weights,
 * ranges) is checked by validateFramework, so a draft that fails it can still be saved.
 */
const normalizerSchema = z.looseObject({
  kind: z.enum(["linear", "log", "inverse_linear", "boolean", "present", "enum_map", "step"]),
  min: z.number().optional(),
  max: z.number().optional(),
  map: z.record(z.string(), z.number()).optional(),
  steps: z.array(z.object({ gte: z.number(), score: z.number() })).optional(),
});

const gateSchema = z.looseObject({
  kind: z.enum(["dimension_min", "spec_min", "spec_true", "spec_in", "evidence"]),
  label: z.string(),
  dimension: z.string().optional(),
  field: z.string().optional(),
  min: z.number().optional(),
  unit: z.string().optional(),
  values: z.array(z.string()).optional(),
  types: z.array(z.string()).optional(),
  minLevel: z.string().optional(),
});

const criterionSchema = z.looseObject({
  key: z.string(),
  label: z.string(),
  field: z.string(),
  weight: z.number(),
  normalizer: normalizerSchema,
  appliesTo: z.array(z.string()).optional(),
  unit: z.string().optional(),
});

export const frameworkDefinitionSchema = z.looseObject({
  code: z.string(),
  version: z.string(),
  name: z.string(),
  sample: z.boolean(),
  missingPolicy: z.string(),
  certificateValidityMonths: z.number(),
  dimensions: z.array(z.looseObject({ key: z.string(), label: z.string(), weight: z.number(), criteria: z.array(criterionSchema) })),
  grades: z.array(z.looseObject({ key: z.string(), label: z.string(), minScore: z.number(), certifiable: z.boolean(), gates: z.array(gateSchema) })),
});

export const saveDraftBody = z.object({ definition: frameworkDefinitionSchema });
export const publishBody = z.object({ confirmVersion: z.string().max(100) });
