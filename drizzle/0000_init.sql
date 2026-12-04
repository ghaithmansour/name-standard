CREATE TYPE "public"."certificate_status" AS ENUM('active', 'superseded', 'revoked');--> statement-breakpoint
CREATE TYPE "public"."device_category" AS ENUM('ai_laptop', 'ai_workstation', 'ai_desktop', 'ai_2in1');--> statement-breakpoint
CREATE TYPE "public"."evaluation_status" AS ENUM('completed', 'superseded');--> statement-breakpoint
CREATE TYPE "public"."evidence_status" AS ENUM('submitted', 'pending', 'verified', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."evidence_type" AS ENUM('spec_sheet', 'security_attestation', 'npu_benchmark');--> statement-breakpoint
CREATE TYPE "public"."framework_status" AS ENUM('draft', 'active', 'retired');--> statement-breakpoint
CREATE TYPE "public"."grade" AS ENUM('platinum', 'gold', 'silver', 'standard', 'basic');--> statement-breakpoint
CREATE TYPE "public"."org_type" AS ENUM('government', 'enterprise', 'education', 'healthcare');--> statement-breakpoint
CREATE TYPE "public"."verifier" AS ENUM('manufacturer', 'lab', 'name_standard');--> statement-breakpoint
CREATE TABLE "activity_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"kind" text NOT NULL,
	"text" text NOT NULL,
	"device_id" uuid
);
--> statement-breakpoint
CREATE TABLE "certificate_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"certificate_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"detail" text
);
--> statement-breakpoint
CREATE TABLE "certificates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"evaluation_id" uuid NOT NULL,
	"device_id" uuid NOT NULL,
	"grade" "grade" NOT NULL,
	"score" numeric(5, 1) NOT NULL,
	"framework_version" text NOT NULL,
	"issued_at" date NOT NULL,
	"expires_at" date NOT NULL,
	"status" "certificate_status" NOT NULL,
	"fingerprint" text NOT NULL,
	"payload" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "device_specs" (
	"device_id" uuid PRIMARY KEY NOT NULL,
	"architecture" text NOT NULL,
	"soc" text NOT NULL,
	"cpu_cores" integer,
	"cpu_threads" integer,
	"cpu_max_ghz" double precision,
	"npu_tops" double precision,
	"gpu" text,
	"gpu_class" text,
	"gpu_tops" double precision,
	"platform_tops" double precision,
	"ram_gb" integer,
	"ram_type" text,
	"ram_max_gb" integer,
	"storage_gb" integer,
	"storage_type" text,
	"display" text,
	"weight_kg" double precision,
	"battery_wh" double precision,
	"battery_life_hours" double precision,
	"battery_test" text,
	"ai_platform" text,
	"root_of_trust" text,
	"secure_boot" boolean,
	"secured_core" boolean,
	"fingerprint" boolean,
	"ir_camera" boolean,
	"self_encrypting_drive" boolean,
	"security_suite" text,
	"remote_mgmt" text,
	"zero_touch" boolean,
	"bios_remote_mgmt" boolean,
	"mdm_supported" boolean,
	"warranty_std_years" integer,
	"warranty_max_years" integer,
	"mil_std_810h" boolean,
	"epeat" text,
	"energy_star" boolean,
	"tco_certified" boolean,
	"source_urls" text[] DEFAULT '{}'::text[] NOT NULL,
	"confidence" text NOT NULL,
	"confidence_note" text
);
--> statement-breakpoint
CREATE TABLE "devices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"vendor_id" uuid NOT NULL,
	"name" text NOT NULL,
	"model" text NOT NULL,
	"category" "device_category" NOT NULL,
	"release_year" integer NOT NULL,
	"os" text NOT NULL,
	"config" text,
	"price_usd" integer NOT NULL,
	"price_date" text NOT NULL,
	"price_source_url" text,
	"price_note" text,
	"summary" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dimension_scores" (
	"evaluation_id" uuid NOT NULL,
	"dimension_key" text NOT NULL,
	"weight" integer NOT NULL,
	"score" numeric(5, 1) NOT NULL,
	"contribution" numeric(6, 2) NOT NULL,
	CONSTRAINT "dimension_scores_evaluation_id_dimension_key_pk" PRIMARY KEY("evaluation_id","dimension_key")
);
--> statement-breakpoint
CREATE TABLE "evaluations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"device_id" uuid NOT NULL,
	"framework_id" uuid NOT NULL,
	"status" "evaluation_status" NOT NULL,
	"total_score" numeric(5, 1) NOT NULL,
	"score_band" "grade" NOT NULL,
	"awarded_grade" "grade" NOT NULL,
	"input_snapshot" jsonb NOT NULL,
	"input_hash" text NOT NULL,
	"result" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "evidence" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"device_id" uuid NOT NULL,
	"type" "evidence_type" NOT NULL,
	"title" text NOT NULL,
	"issuer" text,
	"url" text,
	"sha256" text,
	"status" "evidence_status" NOT NULL,
	"verified_by" "verifier",
	"verified_at" timestamp with time zone,
	"demo" boolean DEFAULT false NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "frameworks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"version" text NOT NULL,
	"name" text NOT NULL,
	"status" "framework_status" NOT NULL,
	"definition" jsonb NOT NULL,
	"checksum" text NOT NULL,
	"published_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "procurement_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"organization" text NOT NULL,
	"org_type" "org_type" NOT NULL,
	"quantity" integer NOT NULL,
	"budget_usd" integer NOT NULL,
	"horizon_years" integer NOT NULL,
	"input" jsonb NOT NULL,
	"result" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recommendation_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile" jsonb NOT NULL,
	"result" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "report_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"subject" jsonb NOT NULL,
	"sha256" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "vendors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"country" text,
	"website" text,
	CONSTRAINT "vendors_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "activity_log" ADD CONSTRAINT "activity_log_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificate_events" ADD CONSTRAINT "certificate_events_certificate_id_certificates_id_fk" FOREIGN KEY ("certificate_id") REFERENCES "public"."certificates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_evaluation_id_evaluations_id_fk" FOREIGN KEY ("evaluation_id") REFERENCES "public"."evaluations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "device_specs" ADD CONSTRAINT "device_specs_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devices" ADD CONSTRAINT "devices_vendor_id_vendors_id_fk" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dimension_scores" ADD CONSTRAINT "dimension_scores_evaluation_id_evaluations_id_fk" FOREIGN KEY ("evaluation_id") REFERENCES "public"."evaluations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evaluations" ADD CONSTRAINT "evaluations_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evaluations" ADD CONSTRAINT "evaluations_framework_id_frameworks_id_fk" FOREIGN KEY ("framework_id") REFERENCES "public"."frameworks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence" ADD CONSTRAINT "evidence_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "activity_log_at_idx" ON "activity_log" USING btree ("at" DESC NULLS LAST);--> statement-breakpoint
CREATE UNIQUE INDEX "certificates_code_key" ON "certificates" USING btree ("code");--> statement-breakpoint
CREATE INDEX "certificates_device_idx" ON "certificates" USING btree ("device_id");--> statement-breakpoint
CREATE UNIQUE INDEX "devices_slug_key" ON "devices" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "devices_category_idx" ON "devices" USING btree ("category");--> statement-breakpoint
CREATE INDEX "evaluations_device_created_idx" ON "evaluations" USING btree ("device_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "evidence_device_idx" ON "evidence" USING btree ("device_id");--> statement-breakpoint
CREATE UNIQUE INDEX "frameworks_code_version_key" ON "frameworks" USING btree ("code","version");