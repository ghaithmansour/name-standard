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

/* Device catalogue (staff). */

export const deviceSlugSchema = z
  .string()
  .max(80, "An address is at most 80 characters.")
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "An address uses lower-case letters, digits and single dashes, like acme-probook-14.");

const text = (max = 300) => z.string().trim().min(1).max(max);
const optText = (max = 300) => z.string().trim().max(max).nullish().transform((v) => (v ? v : null));
const webUrl = z.string().trim().max(2000).pipe(z.url({ protocol: /^https?$/, message: "Use a web address starting with http:// or https://." }));
const optUrl = webUrl.nullish().transform((v) => v ?? null);
const nullInt = (min = 0, max = 1_000_000) => z.number().int().min(min).max(max).nullish().transform((v) => v ?? null);
const nullNum = (min = 0, max = 1_000_000) => z.number().min(min).max(max).nullish().transform((v) => v ?? null);
const nullBool = z.boolean().nullish().transform((v) => v ?? null);
const nullEnum = <const T extends readonly [string, ...string[]]>(values: T) => z.enum(values).nullish().transform((v) => v ?? null);

export const deviceSpecSchema = z.object({
  architecture: z.enum(["x86", "arm"]),
  soc: text(),
  cpuCores: nullInt(1, 512),
  cpuThreads: nullInt(1, 1024),
  cpuMaxGhz: nullNum(0, 10),
  npuTops: nullNum(0, 1000),
  gpu: optText(),
  gpuClass: nullEnum(["integrated", "integrated_high", "discrete", "workstation"]),
  gpuTops: nullNum(0, 10_000),
  platformTops: nullNum(0, 10_000),
  ramGb: nullInt(1, 4096),
  ramType: optText(60),
  ramMaxGb: nullInt(1, 8192),
  storageGb: nullInt(1, 100_000),
  storageType: optText(),
  display: optText(),
  weightKg: nullNum(0, 100),
  batteryWh: nullNum(0, 1000),
  batteryLifeHours: nullNum(0, 200),
  batteryTest: optText(),
  aiPlatform: nullEnum(["copilot_plus", "apple_intelligence", "none"]),
  rootOfTrust: nullEnum(["pluton", "dtpm2", "ftpm2", "secure_enclave", "none"]),
  secureBoot: nullBool,
  securedCore: nullBool,
  fingerprint: nullBool,
  irCamera: nullBool,
  selfEncryptingDrive: nullBool,
  securitySuite: optText(),
  remoteMgmt: nullEnum(["intel_vpro_enterprise", "amd_pro", "qualcomm_business", "apple_mdm", "basic"]),
  zeroTouch: nullBool,
  biosRemoteMgmt: nullBool,
  mdmSupported: nullBool,
  warrantyStdYears: nullInt(0, 20),
  warrantyMaxYears: nullInt(0, 20),
  milStd810h: nullBool,
  epeat: nullEnum(["gold", "silver", "bronze", "none"]),
  energyStar: nullBool,
  tcoCertified: nullBool,
  sourceUrls: z.array(webUrl).min(1, "Add at least one source URL for the specifications."),
  confidence: z.enum(["high", "medium", "low"]),
  confidenceNote: optText(1000),
});

export const deviceInputSchema = z.object({
  vendor: z.union([
    z.object({ id: z.uuid() }),
    z.object({ name: text(120), website: optUrl, country: optText(60) }),
  ]),
  name: text(200),
  model: text(200),
  category: categorySchema,
  releaseYear: z.number().int().min(1990).max(2100),
  os: text(100),
  config: optText(1000),
  priceUsd: z.number().int().min(0).max(1_000_000),
  priceDate: z.string().trim().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use the month as YYYY-MM, like 2025-06."),
  priceSourceUrl: optUrl,
  priceNote: optText(1000),
  summary: optText(2000),
  spec: deviceSpecSchema,
});
export type DeviceInput = z.infer<typeof deviceInputSchema>;

export const deviceCreateBody = deviceInputSchema.extend({ slug: deviceSlugSchema });
export const archiveBody = z.object({ archived: z.boolean() });

export const evidenceInputSchema = z.object({
  type: z.enum(["spec_sheet", "security_attestation", "npu_benchmark"]),
  title: optText(200),
  issuer: optText(200),
  url: optUrl,
  sha256: z.string().trim().regex(/^[0-9a-f]{64}$/i, "A SHA-256 is 64 hexadecimal characters.").nullish().transform((v) => v ?? null),
  notes: optText(2000),
});
export type EvidenceInput = z.infer<typeof evidenceInputSchema>;
