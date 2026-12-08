import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { CertificatePayload } from "@/engine/certificate";
import type {
  AiPlatform,
  EvaluationResult,
  EvidenceLevels,
  FrameworkDefinition,
  GpuClass,
  RemoteMgmtTier,
  RootOfTrust,
  SpecSnapshot,
} from "@/engine/types";

export const deviceCategory = pgEnum("device_category", ["ai_laptop", "ai_workstation", "ai_desktop", "ai_2in1"]);
export const grade = pgEnum("grade", ["platinum", "gold", "silver", "standard", "basic"]);
export const evidenceType = pgEnum("evidence_type", ["spec_sheet", "security_attestation", "npu_benchmark"]);
export const evidenceStatus = pgEnum("evidence_status", ["submitted", "pending", "verified", "rejected"]);
export const verifier = pgEnum("verifier", ["manufacturer", "lab", "name_standard"]);
export const evaluationStatus = pgEnum("evaluation_status", ["completed", "superseded"]);
export const certificateStatus = pgEnum("certificate_status", ["active", "superseded", "revoked"]);
export const orgType = pgEnum("org_type", ["government", "enterprise", "education", "healthcare"]);
export const frameworkStatus = pgEnum("framework_status", ["draft", "active", "retired"]);

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const score = (name: string) => numeric(name, { precision: 5, scale: 1, mode: "number" });

export const staffUsers = pgTable("staff_users", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** Always stored lower-case. */
  username: text("username").notNull().unique(),
  displayName: text("display_name").notNull(),
  passwordHash: text("password_hash").notNull(),
  mustChangePassword: boolean("must_change_password").notNull().default(false),
  disabledAt: timestamp("disabled_at", { withTimezone: true }),
  failedLogins: integer("failed_logins").notNull().default(0),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  createdAt: createdAt(),
  createdBy: uuid("created_by").references((): AnyPgColumn => staffUsers.id),
});

export const staffSessions = pgTable("staff_sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  tokenHash: text("token_hash").notNull().unique(),
  userId: uuid("user_id")
    .notNull()
    .references(() => staffUsers.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
});

export const vendors = pgTable("vendors", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  country: text("country"),
  website: text("website"),
});

export const devices = pgTable(
  "devices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull(),
    vendorId: uuid("vendor_id").notNull().references(() => vendors.id),
    name: text("name").notNull(),
    model: text("model").notNull(),
    category: deviceCategory("category").notNull(),
    releaseYear: integer("release_year").notNull(),
    os: text("os").notNull(),
    config: text("config"),
    priceUsd: integer("price_usd").notNull(),
    priceDate: text("price_date").notNull(),
    priceSourceUrl: text("price_source_url"),
    priceNote: text("price_note"),
    summary: text("summary"),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("devices_slug_key").on(t.slug), index("devices_category_idx").on(t.category)],
);

/** One row per device. Columns mirror SpecSnapshot (scored fields) plus descriptive fields. */
export const deviceSpecs = pgTable("device_specs", {
  deviceId: uuid("device_id")
    .primaryKey()
    .references(() => devices.id, { onDelete: "cascade" }),
  architecture: text("architecture").$type<SpecSnapshot["architecture"]>().notNull(),
  soc: text("soc").notNull(),
  cpuCores: integer("cpu_cores"),
  cpuThreads: integer("cpu_threads"),
  cpuMaxGhz: doublePrecision("cpu_max_ghz"),
  npuTops: doublePrecision("npu_tops"),
  gpu: text("gpu"),
  gpuClass: text("gpu_class").$type<GpuClass>(),
  gpuTops: doublePrecision("gpu_tops"),
  platformTops: doublePrecision("platform_tops"),
  ramGb: integer("ram_gb"),
  ramType: text("ram_type"),
  ramMaxGb: integer("ram_max_gb"),
  storageGb: integer("storage_gb"),
  storageType: text("storage_type"),
  display: text("display"),
  weightKg: doublePrecision("weight_kg"),
  batteryWh: doublePrecision("battery_wh"),
  batteryLifeHours: doublePrecision("battery_life_hours"),
  batteryTest: text("battery_test"),
  aiPlatform: text("ai_platform").$type<AiPlatform>(),
  rootOfTrust: text("root_of_trust").$type<RootOfTrust>(),
  secureBoot: boolean("secure_boot"),
  securedCore: boolean("secured_core"),
  fingerprint: boolean("fingerprint"),
  irCamera: boolean("ir_camera"),
  selfEncryptingDrive: boolean("self_encrypting_drive"),
  securitySuite: text("security_suite"),
  remoteMgmt: text("remote_mgmt").$type<RemoteMgmtTier>(),
  zeroTouch: boolean("zero_touch"),
  biosRemoteMgmt: boolean("bios_remote_mgmt"),
  mdmSupported: boolean("mdm_supported"),
  warrantyStdYears: integer("warranty_std_years"),
  warrantyMaxYears: integer("warranty_max_years"),
  milStd810h: boolean("mil_std_810h"),
  epeat: text("epeat").$type<SpecSnapshot["epeat"]>(),
  energyStar: boolean("energy_star"),
  tcoCertified: boolean("tco_certified"),
  sourceUrls: text("source_urls").array().notNull().default(sql`'{}'::text[]`),
  confidence: text("confidence").$type<"high" | "medium" | "low">().notNull(),
  confidenceNote: text("confidence_note"),
});

export const frameworks = pgTable(
  "frameworks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull(),
    version: text("version").notNull(),
    name: text("name").notNull(),
    status: frameworkStatus("status").notNull(),
    definition: jsonb("definition").$type<FrameworkDefinition>().notNull(),
    checksum: text("checksum").notNull(),
    publishedAt: timestamp("published_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("frameworks_code_version_key").on(t.code, t.version),
    // Exactly one framework can be active at a time.
    uniqueIndex("frameworks_one_active").on(t.status).where(sql`status = 'active'`),
    // At most one draft can exist at a time.
    uniqueIndex("frameworks_one_draft").on(t.status).where(sql`status = 'draft'`),
  ],
);

export const evidence = pgTable(
  "evidence",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    deviceId: uuid("device_id")
      .notNull()
      .references(() => devices.id, { onDelete: "cascade" }),
    type: evidenceType("type").notNull(),
    title: text("title").notNull(),
    issuer: text("issuer"),
    url: text("url"),
    sha256: text("sha256"),
    status: evidenceStatus("status").notNull(),
    verifiedBy: verifier("verified_by"),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    demo: boolean("demo").notNull().default(false),
    notes: text("notes"),
    createdAt: createdAt(),
  },
  (t) => [index("evidence_device_idx").on(t.deviceId)],
);

export const evaluations = pgTable(
  "evaluations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    deviceId: uuid("device_id")
      .notNull()
      .references(() => devices.id, { onDelete: "cascade" }),
    frameworkId: uuid("framework_id")
      .notNull()
      .references(() => frameworks.id),
    status: evaluationStatus("status").notNull(),
    totalScore: score("total_score").notNull(),
    scoreBand: grade("score_band").notNull(),
    awardedGrade: grade("awarded_grade").notNull(),
    inputSnapshot: jsonb("input_snapshot").$type<{ spec: SpecSnapshot; evidence: EvidenceLevels }>().notNull(),
    inputHash: text("input_hash").notNull(),
    result: jsonb("result").$type<EvaluationResult>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("evaluations_device_created_idx").on(t.deviceId, t.createdAt.desc()),
    // A device has at most one current (completed) evaluation, even under concurrent writes.
    uniqueIndex("evaluations_one_completed_per_device").on(t.deviceId).where(sql`status = 'completed'`),
  ],
);

export const dimensionScores = pgTable(
  "dimension_scores",
  {
    evaluationId: uuid("evaluation_id")
      .notNull()
      .references(() => evaluations.id, { onDelete: "cascade" }),
    dimensionKey: text("dimension_key").notNull(),
    weight: integer("weight").notNull(),
    score: score("score").notNull(),
    contribution: numeric("contribution", { precision: 6, scale: 2, mode: "number" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.evaluationId, t.dimensionKey] })],
);

export const certificates = pgTable(
  "certificates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull(),
    evaluationId: uuid("evaluation_id")
      .notNull()
      .references(() => evaluations.id, { onDelete: "cascade" }),
    deviceId: uuid("device_id")
      .notNull()
      .references(() => devices.id, { onDelete: "cascade" }),
    grade: grade("grade").notNull(),
    score: score("score").notNull(),
    frameworkVersion: text("framework_version").notNull(),
    issuedAt: date("issued_at", { mode: "string" }).notNull(),
    expiresAt: date("expires_at", { mode: "string" }).notNull(),
    status: certificateStatus("status").notNull(),
    fingerprint: text("fingerprint").notNull(),
    payload: jsonb("payload").$type<CertificatePayload>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("certificates_code_key").on(t.code),
    index("certificates_device_idx").on(t.deviceId),
    // A device has at most one active certificate, even under concurrent writes.
    uniqueIndex("certificates_one_active_per_device").on(t.deviceId).where(sql`status = 'active'`),
  ],
);

export const certificateEvents = pgTable("certificate_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  certificateId: uuid("certificate_id")
    .notNull()
    .references(() => certificates.id, { onDelete: "cascade" }),
  kind: text("kind").$type<"issued" | "superseded" | "revoked" | "verified_lookup">().notNull(),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  detail: text("detail"),
  actorId: uuid("actor_id").references(() => staffUsers.id, { onDelete: "set null" }),
});

export const procurementRequests = pgTable("procurement_requests", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull(),
  organization: text("organization").notNull(),
  orgType: orgType("org_type").notNull(),
  quantity: integer("quantity").notNull(),
  budgetUsd: integer("budget_usd").notNull(),
  horizonYears: integer("horizon_years").notNull(),
  input: jsonb("input").$type<Record<string, unknown>>().notNull(),
  result: jsonb("result").$type<Record<string, unknown>>().notNull(),
  createdAt: createdAt(),
});

export const recommendationRuns = pgTable("recommendation_runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  profile: jsonb("profile").$type<Record<string, unknown>>().notNull(),
  result: jsonb("result").$type<Record<string, unknown>>().notNull(),
  createdAt: createdAt(),
});

export const reportLog = pgTable("report_log", {
  id: uuid("id").primaryKey().defaultRandom(),
  kind: text("kind").$type<"evaluation" | "comparison" | "procurement" | "certificate">().notNull(),
  subject: jsonb("subject").$type<Record<string, unknown>>().notNull(),
  sha256: text("sha256").notNull(),
  createdAt: createdAt(),
});

/** Human-readable audit trail shown on the dashboard. */
export const activityLog = pgTable(
  "activity_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
    kind: text("kind").notNull(),
    text: text("text").notNull(),
    deviceId: uuid("device_id").references(() => devices.id, { onDelete: "cascade" }),
    actorId: uuid("actor_id").references(() => staffUsers.id, { onDelete: "set null" }),
  },
  (t) => [index("activity_log_at_idx").on(t.at.desc())],
);
