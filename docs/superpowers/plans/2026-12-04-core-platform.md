# Name Standard Core Platform Implementation Plan (Plan 1 of 2)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build everything below the UI — pure evaluation/grading/certificate/compare/decision/procurement engines, the Postgres schema with real-device seed data, application services, the `/api/v1` REST API, PDF reports and the technical documentation.

**Architecture:** Next.js (App Router) monolith. Pure, deterministic engines in `src/engine` (no I/O) are called by services in `src/server/services`, which persist through Drizzle to Postgres — embedded PGlite locally/tests, Supabase in production, selected by `DATABASE_URL`. Route handlers in `src/app/api/v1` are thin Zod-validated wrappers over services.

**Tech Stack:** Node 26, Next.js (latest), React 19, TypeScript strict, Tailwind v4, Drizzle ORM + drizzle-kit, @electric-sql/pglite, postgres (postgres-js), zod, @react-pdf/renderer, qrcode, vitest.

**Spec:** `docs/superpowers/specs/2026-12-04-name-standard-platform-design.md`

**Plan 2 (separate, after the visual direction is chosen):** design system, all 8 module screens + public verify page, Playwright E2E, Vercel/Supabase deployment.

## Global Constraints

- Score and grade are distinct: awarded grade = highest grade whose score range is reached **and** all its gates pass.
- Grade ranges: Platinum 90–100, Gold 80–89.9, Silver 70–79.9, Standard 60–69.9, Basic < 60 (no certificate).
- Dimension weights: hardware 30, ai 30, security 20, manageability 10, usability 10.
- Totals computed in integer tenths × weight percent; rounded half-up to 0.1. No float accumulation in displayed numbers.
- Rules are data: no grade/criterion thresholds in components or services — only in `src/engine/frameworks/*` and `src/engine/assumptions/*`.
- Every evaluation stores input snapshot, framework version + checksum, input hash, full trace.
- Certificate code format `NS-YYYY-MMDD-XXXX` (XXXX = 4 upper-case hex). Fingerprint = SHA-256 hex of canonical JSON payload.
- Certificates and certificate PDFs carry: "Specimen — issued under sample criteria for demonstration; not a certification of the named product."
- Write endpoints require header `x-demo-passcode` equal to `DEMO_PASSCODE` when that env var is set.
- Device specs carry `sourceUrls`; prices labelled indicative with `priceDate`.
- All money in whole USD integers; all API JSON keys camelCase.
- Pages/handlers that touch the DB declare `export const dynamic = "force-dynamic"` (no DB access at build time).

## Review Focus

1. Device with a null spec field that a criterion needs → criterion scores 0, listed in `dataGaps`; not-applicable criteria (battery/weight on desktops) are excluded and weights renormalised — never NaN. (Task 3)
2. Evidence rejected after a certificate was issued → re-evaluation drops the grade; the active certificate is not silently left at the old grade — it is marked `superseded` and verify reports it. (Task 11)
3. Compare called with 1, 5, or duplicate slugs, or an unknown slug → 400 with a clear message, not a 500. (Tasks 6, 13)
4. Procurement with a budget smaller than one unit, or quantity 0 / negative → no division by zero; `affordableUnits` 0 and `withinBudget` false; validation rejects quantity < 1. (Tasks 8, 13)
5. Verify lookup for a code that does not exist, is lower-case, or has whitespace → normalised (trim + upper) and returns `not_found`, never throws. (Tasks 11, 13)

---

## File structure

```
src/engine/
  types.ts                 shared domain types (Task 2)
  canonical.ts             canonicalJson, sha256Hex (Task 2)
  normalize.ts             normalizers (Task 2)
  evaluate.ts              evaluateDevice, combineDimensions (Task 3)
  grading.ts               determineGrade, evidenceLevel (Task 4)
  frameworks/nsf-1.0.ts    NSF v1.0 sample framework (data) (Task 3/4)
  certificate.ts           certificate code/payload/fingerprint/verify (Task 5)
  compare.ts               compareDevices, COMPARE_ROWS (Task 6)
  decision.ts              recommend, DEFAULT_DECISION_CONFIG (Task 7)
  procurement.ts           analyzeProcurement (Task 8)
  assumptions/tco-2026.ts  TCO assumptions set (Task 8)
src/server/db/
  schema.ts  client.ts  migrate.ts  (Task 9)
  seed/devices.data.ts  seed/evidence.data.ts  seed/index.ts (Task 10)
src/server/services/
  devices.ts evaluations.ts evidence.ts certificates.ts dashboard.ts (Task 11)
  analysis.ts (compare/recommend/procurement over DB) (Task 12)
src/server/http.ts         (Task 13)
src/app/api/v1/**/route.ts (Task 13)
src/server/reports/        (Task 14)
drizzle/                   generated SQL migrations (Task 9)
tests/unit/**  tests/integration/**  tests/fixtures/**
docs/*.md                  (Task 15)
```

---

### Task 1: Project scaffold and toolchain

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `eslint.config.mjs`, `vitest.config.ts`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css`, `.env.example`, `tests/unit/smoke.test.ts`

- [ ] **Step 1:** Scaffold with `npx create-next-app@latest name-standard --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm --yes` in the scratchpad directory (repo root is non-empty), then copy everything except `.git` and `node_modules` into the repo root and run `npm install`.
- [ ] **Step 2:** `npm i drizzle-orm @electric-sql/pglite postgres zod @react-pdf/renderer qrcode` and `npm i -D drizzle-kit vitest @vitest/coverage-v8 tsx @types/qrcode`.
- [ ] **Step 3:** `next.config.ts`: `serverExternalPackages: ["@electric-sql/pglite", "@react-pdf/renderer"]`, `outputFileTracingIncludes: { "/**": ["./drizzle/**"] }`. `vitest.config.ts`: node environment, `@` alias → `src`, include `tests/**/*.test.ts`, `testTimeout: 30000`.
- [ ] **Step 4:** Scripts: `"test": "vitest run"`, `"test:watch": "vitest"`, `"typecheck": "tsc --noEmit"`, `"db:generate": "drizzle-kit generate"`, `"db:migrate": "tsx scripts/migrate.ts"`, `"db:seed": "tsx scripts/seed.ts"`.
- [ ] **Step 5:** Smoke test `tests/unit/smoke.test.ts`: `expect(1 + 1).toBe(2)`. Run `npm test` → PASS; `npm run typecheck` → no errors; `npm run build` → success.
- [ ] **Step 6:** `.env.example` with `DATABASE_URL=` (empty → PGlite), `PGLITE_DIR=./.data/pglite`, `DEMO_PASSCODE=`, `PUBLIC_BASE_URL=http://localhost:3000`. Commit `chore: scaffold Next.js app with toolchain`.

### Task 2: Engine types, canonical hashing, normalizers

**Files:**
- Create: `src/engine/types.ts`, `src/engine/canonical.ts`, `src/engine/normalize.ts`
- Test: `tests/unit/canonical.test.ts`, `tests/unit/normalize.test.ts`

**Interfaces — Produces (`types.ts`):**
```ts
export type GradeKey = "platinum" | "gold" | "silver" | "standard" | "basic";
export const GRADE_ORDER: GradeKey[] = ["platinum", "gold", "silver", "standard", "basic"];
export type DimensionKey = "hardware" | "ai" | "security" | "manageability" | "usability";
export type DeviceCategory = "ai_laptop" | "ai_workstation" | "ai_desktop" | "ai_2in1";
export type RootOfTrust = "pluton" | "dtpm2" | "ftpm2" | "secure_enclave" | "none";
export type RemoteMgmtTier = "intel_vpro_enterprise" | "amd_pro" | "qualcomm_business" | "apple_mdm" | "basic";
export type AiPlatform = "copilot_plus" | "apple_intelligence" | "none";
export type GpuClass = "integrated" | "integrated_high" | "discrete" | "workstation";
export type EvidenceType = "spec_sheet" | "security_attestation" | "npu_benchmark";
export type EvidenceLevel = "none" | "submitted" | "manufacturer" | "lab"; // ordered
export interface SpecSnapshot {
  category: DeviceCategory; architecture: "x86" | "arm";
  cpuCores: number | null; cpuMaxGhz: number | null; npuTops: number | null; platformTops: number | null;
  gpuClass: GpuClass | null; ramGb: number | null; ramType: string | null; storageGb: number | null;
  weightKg: number | null; batteryLifeHours: number | null; aiPlatform: AiPlatform | null;
  rootOfTrust: RootOfTrust | null; secureBoot: boolean | null; securedCore: boolean | null;
  fingerprint: boolean | null; irCamera: boolean | null; selfEncryptingDrive: boolean | null;
  securitySuite: string | null; remoteMgmt: RemoteMgmtTier | null; zeroTouch: boolean | null;
  biosRemoteMgmt: boolean | null; mdmSupported: boolean | null; warrantyStdYears: number | null;
  warrantyMaxYears: number | null; milStd810h: boolean | null; epeat: "gold" | "silver" | "bronze" | "none" | null;
}
export type EvidenceLevels = Record<EvidenceType, EvidenceLevel>;
export type Normalizer =
  | { kind: "linear"; min: number; max: number }
  | { kind: "log"; min: number; max: number }
  | { kind: "inverse_linear"; min: number; max: number }
  | { kind: "boolean" }
  | { kind: "present" }
  | { kind: "enum_map"; map: Record<string, number> }
  | { kind: "step"; steps: { gte: number; score: number }[] };
export interface CriterionDef { key: string; label: string; field: keyof SpecSnapshot; weight: number; normalizer: Normalizer; appliesTo?: DeviceCategory[]; unit?: string }
export interface DimensionDef { key: DimensionKey; label: string; weight: number; criteria: CriterionDef[] }
export type GateDef =
  | { kind: "dimension_min"; dimension: DimensionKey; min: number; label: string }
  | { kind: "spec_min"; field: keyof SpecSnapshot; min: number; label: string; unit?: string }
  | { kind: "spec_true"; field: keyof SpecSnapshot; label: string }
  | { kind: "spec_in"; field: keyof SpecSnapshot; values: string[]; label: string }
  | { kind: "evidence"; types: EvidenceType[]; minLevel: Exclude<EvidenceLevel, "none">; label: string };
export interface GradeDef { key: GradeKey; label: string; minScore: number; certifiable: boolean; gates: GateDef[] }
export interface FrameworkDefinition { code: string; version: string; name: string; sample: boolean; missingPolicy: "zero_and_flag"; certificateValidityMonths: number; dimensions: DimensionDef[]; grades: GradeDef[] }
export interface CriterionResult { key: string; label: string; field: keyof SpecSnapshot; rawValue: unknown; score: number; weight: number; status: "scored" | "missing" | "not_applicable" }
export interface DimensionResult { key: DimensionKey; label: string; weight: number; score: number; contribution: number; criteria: CriterionResult[] }
export interface GateResult { label: string; kind: GateDef["kind"]; passed: boolean; actual: string; required: string }
export interface GradeCheck { grade: GradeKey; inRange: boolean; gates: GateResult[]; eligible: boolean }
export interface GradeOutcome { scoreBand: GradeKey; awardedGrade: GradeKey; certifiable: boolean; checks: GradeCheck[]; heldBackBy: { grade: GradeKey; gates: GateResult[] }[]; nextGrade: { grade: GradeKey; pointsNeeded: number; failingGates: GateResult[] } | null }
export interface EvaluationResult extends GradeOutcome { frameworkCode: string; frameworkVersion: string; frameworkChecksum: string; total: number; dimensions: DimensionResult[]; dataGaps: string[]; inputHash: string }
```

**`canonical.ts`:** `canonicalJson(value: unknown): string` (recursively sorted object keys, arrays kept in order, `undefined` dropped) and `sha256Hex(text: string): string` (node:crypto).

**`normalize.ts`:** `normalize(value: unknown, n: Normalizer): number | null` — returns 0–100 (unrounded), or `null` when value is null/undefined. `linear`/`inverse_linear` clamp; `log` = `clamp((ln v − ln min)/(ln max − ln min))`; `step` picks the highest `gte` ≤ value; `enum_map` unknown key → 0; `present` = non-empty string → 100 else 0.

- [ ] **Step 1: Write failing tests**
```ts
// canonical.test.ts
expect(canonicalJson({ b: 1, a: { d: [3, 1], c: true } })).toBe('{"a":{"c":true,"d":[3,1]},"b":1}');
expect(canonicalJson({ a: 1, x: undefined })).toBe('{"a":1}');
expect(sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
// normalize.test.ts
expect(normalize(45, { kind: "linear", min: 0, max: 100 })).toBe(45);
expect(normalize(150, { kind: "linear", min: 0, max: 100 })).toBe(100);
expect(normalize(1.0, { kind: "inverse_linear", min: 1.0, max: 2.2 })).toBe(100);
expect(normalize(2.2, { kind: "inverse_linear", min: 1.0, max: 2.2 })).toBe(0);
expect(normalize(40, { kind: "log", min: 10, max: 80 })).toBeCloseTo(66.667, 2);
expect(normalize(true, { kind: "boolean" })).toBe(100);
expect(normalize(false, { kind: "boolean" })).toBe(0);
expect(normalize("pluton", { kind: "enum_map", map: { pluton: 100 } })).toBe(100);
expect(normalize("weird", { kind: "enum_map", map: { pluton: 100 } })).toBe(0);
expect(normalize(32, { kind: "step", steps: [{ gte: 64, score: 100 }, { gte: 32, score: 80 }, { gte: 0, score: 20 }] })).toBe(80);
expect(normalize("HP Wolf Security", { kind: "present" })).toBe(100);
expect(normalize(null, { kind: "linear", min: 0, max: 1 })).toBeNull();
```
- [ ] **Step 2:** `npx vitest run tests/unit/canonical.test.ts tests/unit/normalize.test.ts` → FAIL (modules missing).
- [ ] **Step 3:** Implement the three files per the interfaces above.
- [ ] **Step 4:** Re-run → PASS. Commit `feat(engine): domain types, canonical hashing, normalizers`.

### Task 3: NSF v1.0 framework data and evaluation engine

**Files:**
- Create: `src/engine/frameworks/nsf-1.0.ts`, `src/engine/evaluate.ts`, `tests/fixtures/mini-framework.ts`, `tests/fixtures/specs.ts`
- Test: `tests/unit/evaluate.test.ts`, `tests/unit/framework.test.ts`

**Interfaces — Produces:**
- `NSF_1_0: FrameworkDefinition` and `frameworkChecksum(f: FrameworkDefinition): string` (= `sha256Hex(canonicalJson(f))`).
- `combineDimensions(dims: { score: number; weight: number }[]): { contributions: number[]; total: number }` — scores in 0.1 precision, weights integer percent; contributions to 2 dp; total = round-half-up(Σ round(score×10) × weight / 100) / 10.
- `scoreDimensions(spec: SpecSnapshot, f: FrameworkDefinition): { dimensions: DimensionResult[]; dataGaps: string[] }` — criterion scores rounded to 0.1; dimension score = Σ(score×weight)/Σ(weight of applicable criteria), rounded half-up to 0.1; `not_applicable` criteria excluded from the denominator; `missing` criteria count with score 0 and their key goes into `dataGaps`.
- `evaluateDevice(input: { spec: SpecSnapshot; evidence: EvidenceLevels }, f: FrameworkDefinition): EvaluationResult` — calls `scoreDimensions`, `combineDimensions`, `determineGrade` (Task 4); `inputHash = sha256Hex(canonicalJson({ spec, evidence, framework: checksum }))`.

**NSF v1.0 criteria (exact data):**

| Dimension (weight) | Criterion key · field · normalizer · weight |
|---|---|
| hardware (30) | cpu_cores · cpuCores · linear 4→16 · 25; cpu_clock · cpuMaxGhz · linear 3.0→5.5 · 15; memory · ramGb · log 8→128 · 25; memory_type · ramType · enum {lpddr5x:100, unified:100, ddr5:85, lpddr5:80, ddr4:50} · 10; storage · storageGb · log 256→4096 · 10; graphics · gpuClass · enum {workstation:100, discrete:85, integrated_high:65, integrated:45} · 15 |
| ai (30) | npu · npuTops · log 10→80 · 40; platform_tops · platformTops · log 20→1000 · 20; ai_platform · aiPlatform · enum {copilot_plus:100, apple_intelligence:90, none:30} · 15; local_model_memory · ramGb · step [64→100, 32→80, 16→50, 0→20] · 25 |
| security (20) | root_of_trust · rootOfTrust · enum {pluton:100, secure_enclave:100, dtpm2:90, ftpm2:75, none:0} · 30; secure_boot · secureBoot · boolean · 15; secured_core · securedCore · boolean · 10; fingerprint · fingerprint · boolean · 10; ir_camera · irCamera · boolean · 10; drive_encryption · selfEncryptingDrive · boolean · 10; security_suite · securitySuite · present · 15 |
| manageability (10) | remote_mgmt · remoteMgmt · enum {intel_vpro_enterprise:100, amd_pro:90, qualcomm_business:75, apple_mdm:75, basic:40} · 40; zero_touch · zeroTouch · boolean · 20; bios_remote · biosRemoteMgmt · boolean · 20; mdm · mdmSupported · boolean · 20 |
| usability (10) | warranty_std · warrantyStdYears · linear 1→3 · 20; warranty_max · warrantyMaxYears · linear 3→5 · 10; battery · batteryLifeHours · linear 8→24 · 20 · appliesTo mobile; weight · weightKg · inverse_linear 1.0→2.2 · 20 · appliesTo mobile; durability · milStd810h · boolean · 15; sustainability · epeat · enum {gold:100, silver:70, bronze:40, none:0} · 15 |

Mobile = `["ai_laptop", "ai_2in1", "ai_workstation"]`. `code: "NSF"`, `version: "1.0"`, `name: "Name Standard Framework"`, `sample: true`, `certificateValidityMonths: 24`. Grades: see Task 4.

**Fixture `mini-framework.ts`:** dimensions A (weight 60: criterion c1 · npuTops · linear 0→100 · 1) and B (weight 40: c2 · secureBoot · boolean · 1; c3 · rootOfTrust · enum {pluton:100, none:0} · 1; c4 · batteryLifeHours · linear 0→10 · 1 · appliesTo ["ai_laptop"]); grades gold (min 40, gate evidence [spec_sheet] ≥ manufacturer), silver (min 30, no gates, certifiable), basic (min 0, not certifiable).
**Fixture `specs.ts`:** `baseSpec(overrides?: Partial<SpecSnapshot>): SpecSnapshot` (all nulls except `category: "ai_laptop"`, `architecture: "arm"`), `allVerified: EvidenceLevels` (all `"lab"`), `noEvidence` (all `"none"`).

- [ ] **Step 1: Write failing tests**
```ts
// evaluate.test.ts
test("combineDimensions reproduces the reference total", () => {
  const r = combineDimensions([{ score: 81.0, weight: 30 }, { score: 88.5, weight: 30 }, { score: 86.0, weight: 20 }, { score: 78.0, weight: 10 }, { score: 83.5, weight: 10 }]);
  expect(r.contributions).toEqual([24.3, 26.55, 17.2, 7.8, 8.35]);
  expect(r.total).toBe(84.2);
});
test("half-up rounding at .x5", () => {
  expect(combineDimensions([{ score: 70.5, weight: 50 }, { score: 70.0, weight: 50 }]).total).toBe(70.3); // 70.25 → 70.3
});
test("mini framework scoring", () => {
  const spec = baseSpec({ npuTops: 45, secureBoot: true, rootOfTrust: "none", batteryLifeHours: 5 });
  const r = evaluateDevice({ spec, evidence: allVerified }, MINI);
  expect(r.dimensions.map(d => d.score)).toEqual([45, 50]);   // B = (100+0+50)/3 = 50
  expect(r.total).toBe(47);
});
test("not-applicable criteria are excluded, missing count as zero and are flagged", () => {
  const spec = baseSpec({ category: "ai_desktop", npuTops: 45, secureBoot: true, rootOfTrust: null });
  const r = evaluateDevice({ spec, evidence: allVerified }, MINI);
  const b = r.dimensions[1];
  expect(b.criteria.find(c => c.key === "c4")!.status).toBe("not_applicable");
  expect(b.criteria.find(c => c.key === "c3")!.status).toBe("missing");
  expect(b.score).toBe(50); // (100 + 0) / 2
  expect(r.dataGaps).toEqual(["c3"]);
});
test("evaluation is deterministic and hash changes with input", () => {
  const spec = baseSpec({ npuTops: 45 });
  const a = evaluateDevice({ spec, evidence: allVerified }, MINI);
  expect(evaluateDevice({ spec, evidence: allVerified }, MINI)).toEqual(a);
  expect(evaluateDevice({ spec: { ...spec, npuTops: 46 }, evidence: allVerified }, MINI).inputHash).not.toBe(a.inputHash);
});
// framework.test.ts
test("NSF 1.0 dimension weights sum to 100 and keys are unique", ...);           // 30+30+20+10+10
test("NSF 1.0 grades are ordered platinum→basic with minScores 90/80/70/60/0", ...);
test("every NSF criterion field exists on SpecSnapshot fixture keys", ...);
test("all scores stay within 0–100 for an all-max and an all-null spec", ...);
```
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement `nsf-1.0.ts` (dimensions; grades from Task 4 table — write them now) and `evaluate.ts` (temporarily stub `determineGrade` import until Task 4 lands, or implement Task 4 first if executing serially).
- [ ] **Step 4:** Run → PASS. Commit `feat(engine): NSF v1.0 sample framework and evaluation engine`.

### Task 4: Grading — score band vs awarded grade

**Files:**
- Create: `src/engine/grading.ts`
- Modify: `src/engine/frameworks/nsf-1.0.ts` (grades)
- Test: `tests/unit/grading.test.ts`

**NSF v1.0 grades (exact data):**
- platinum · min 90 · certifiable · gates: evidence [spec_sheet, security_attestation, npu_benchmark] ≥ lab ("All evidence verified by an independent lab"); spec_min npuTops 40 ("NPU ≥ 40 TOPS"); dimension_min security 85 ("Security ≥ 85"); spec_in rootOfTrust [pluton, dtpm2, secure_enclave] ("Hardware-isolated root of trust"); spec_true secureBoot ("Secure boot"); spec_min warrantyStdYears 3 ("Standard warranty ≥ 3 years").
- gold · min 80 · certifiable · gates: evidence [spec_sheet, security_attestation, npu_benchmark] ≥ manufacturer ("Evidence verified by manufacturer or lab"); spec_min npuTops 40; dimension_min security 75; spec_in rootOfTrust [pluton, dtpm2, ftpm2, secure_enclave] ("TPM 2.0 or equivalent"); spec_true secureBoot.
- silver · min 70 · certifiable · gates: evidence [spec_sheet, security_attestation] ≥ submitted ("Core evidence submitted"); spec_min npuTops 16 ("NPU ≥ 16 TOPS"); dimension_min security 65.
- standard · min 60 · certifiable · gates: evidence [spec_sheet] ≥ submitted ("Spec sheet on file").
- basic · min 0 · not certifiable · no gates.

**Interfaces — Produces:**
- `evidenceLevelRank(l: EvidenceLevel): number` (none 0, submitted 1, manufacturer 2, lab 3).
- `checkGate(g: GateDef, ctx: { spec: SpecSnapshot; evidence: EvidenceLevels; dimensionScores: Record<DimensionKey, number> }): GateResult` — `actual`/`required` are human strings, e.g. `"45 TOPS"` / `"≥ 40 TOPS"`, `"pending"` / `"manufacturer or lab"`; a null spec value fails.
- `determineGrade(total: number, ctx, grades: GradeDef[]): GradeOutcome` — `scoreBand` = first grade with total ≥ minScore; `awardedGrade` = first grade with inRange && all gates pass; `heldBackBy` = every grade above `awardedGrade` that is inRange, with its failing gates; `nextGrade` = the grade immediately above `awardedGrade` (null for platinum) with `pointsNeeded = max(0, round1(minScore − total))` and its failing gates.

- [ ] **Step 1: Write failing tests**
```ts
const ctx = (o = {}) => ({
  spec: baseSpec({ npuTops: 45, rootOfTrust: "pluton", secureBoot: true, warrantyStdYears: 3 }),
  evidence: { spec_sheet: "manufacturer", security_attestation: "lab", npu_benchmark: "submitted" } as EvidenceLevels,
  dimensionScores: { hardware: 81, ai: 88.5, security: 86, manageability: 78, usability: 83.5 }, ...o });
test("84.2 in Gold range is awarded Silver when benchmark evidence is pending", () => {
  const g = determineGrade(84.2, ctx(), NSF_1_0.grades);
  expect(g.scoreBand).toBe("gold");
  expect(g.awardedGrade).toBe("silver");
  expect(g.heldBackBy).toHaveLength(1);
  expect(g.heldBackBy[0].grade).toBe("gold");
  expect(g.heldBackBy[0].gates.map(x => x.label)).toEqual(["Evidence verified by manufacturer or lab"]);
  expect(g.nextGrade).toMatchObject({ grade: "gold", pointsNeeded: 0 });
});
test("verifying the benchmark lifts it to Gold", () => {
  const c = ctx(); c.evidence.npu_benchmark = "manufacturer";
  expect(determineGrade(84.2, c, NSF_1_0.grades).awardedGrade).toBe("gold");
});
test("Apple-class 38 TOPS NPU is capped below Gold by the NPU gate", () => {
  const c = ctx({ spec: baseSpec({ npuTops: 38, rootOfTrust: "secure_enclave", secureBoot: true }), evidence: allVerified });
  const g = determineGrade(85, c, NSF_1_0.grades);
  expect(g.awardedGrade).toBe("silver");
  expect(g.heldBackBy[0].gates[0]).toMatchObject({ passed: false, actual: "38 TOPS", required: "≥ 40 TOPS" });
});
test("score band equals awarded grade when all gates pass", () => {
  expect(determineGrade(91, ctx({ evidence: allVerified }), NSF_1_0.grades)).toMatchObject({ scoreBand: "platinum", awardedGrade: "platinum", heldBackBy: [], nextGrade: null });
});
test("below 60 is basic and not certifiable", () => {
  expect(determineGrade(59.9, ctx({ evidence: allVerified }), NSF_1_0.grades)).toMatchObject({ awardedGrade: "basic", certifiable: false });
});
test("null spec value fails a spec gate rather than throwing", () => {
  const c = ctx({ spec: baseSpec({ npuTops: null, rootOfTrust: "pluton", secureBoot: true }), evidence: allVerified });
  expect(determineGrade(85, c, NSF_1_0.grades).awardedGrade).toBe("standard");
});
test("pointsNeeded for a 77.4 Silver device is 2.6 to Gold", () => {
  expect(determineGrade(77.4, ctx({ evidence: allVerified }), NSF_1_0.grades).nextGrade).toMatchObject({ grade: "gold", pointsNeeded: 2.6 });
});
```
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run full unit suite → PASS. Commit `feat(engine): grade gates separate score band from awarded grade`.

### Task 5: Certificate engine

**Files:** Create `src/engine/certificate.ts`; Test `tests/unit/certificate.test.ts`

**Interfaces — Produces:**
```ts
export interface CertificatePayload { code: string; deviceSlug: string; deviceName: string; frameworkCode: string; frameworkVersion: string; frameworkChecksum: string; inputHash: string; score: number; grade: GradeKey; issuedAt: string; expiresAt: string; specimen: true }
export type CertificateState = "valid" | "expired" | "revoked" | "superseded" | "tampered" | "not_found";
export function certificateCode(issuedAt: Date, seed: string): string;          // NS-YYYY-MMDD-XXXX, XXXX = first 4 hex of sha256(seed), upper-case, UTC date
export function addMonths(isoDate: string, months: number): string;            // YYYY-MM-DD
export function fingerprint(p: CertificatePayload): string;                     // sha256Hex(canonicalJson(p))
export function verifyCertificate(stored: { payload: CertificatePayload; fingerprint: string; status: "active" | "superseded" | "revoked" } | null, today: string): { state: CertificateState; recomputed: string | null };
export function normalizeCode(input: string): string;                          // trim + upper-case
export const SPECIMEN_NOTICE = "Specimen — issued under sample criteria for demonstration; not a certification of the named product.";
```
Order of checks in `verifyCertificate`: null → not_found; recomputed ≠ stored → tampered; revoked; superseded; `today > expiresAt` → expired; else valid.

- [ ] **Step 1: Failing tests** — code format `/^NS-2026-1204-[0-9A-F]{4}$/` for `new Date("2026-12-04T10:00:00Z")`; same seed → same code; `addMonths("2026-12-04", 24) === "2028-12-04"`; `addMonths("2026-01-31", 1) === "2026-02-28"`; fingerprint stable across key order; `verifyCertificate` returns each of the six states (tamper by changing `score` to 99 without re-fingerprinting); `normalizeCode("  ns-2026-1204-7f3a ") === "NS-2026-1204-7F3A"`.
- [ ] **Step 2–4:** FAIL → implement → PASS. Commit `feat(engine): certificate codes, fingerprints and verification`.

### Task 6: Comparison engine

**Files:** Create `src/engine/compare.ts`; Test `tests/unit/compare.test.ts`

**Interfaces — Produces:**
```ts
export interface CompareDevice { slug: string; name: string; vendor: string; priceUsd: number; spec: SpecSnapshot; evaluation: EvaluationResult }
export interface CompareRow { group: "overview" | DimensionKey; key: string; label: string; unit?: string; better: "higher" | "lower" | "none"; values: (number | string | boolean | null)[]; best: number[]; deltas: (number | null)[]; allEqual: boolean }
export interface Comparison { devices: Pick<CompareDevice, "slug" | "name" | "vendor" | "priceUsd">[]; baselineIndex: number; rows: CompareRow[] }
export class CompareError extends Error {}
export const COMPARE_ROWS: { group: CompareRow["group"]; key: string; label: string; unit?: string; better: CompareRow["better"]; get: (d: CompareDevice) => number | string | boolean | null }[];
export function compareDevices(devices: CompareDevice[], baselineSlug?: string): Comparison;
```
Rows: overview (total score ↑, awarded grade (rank ↑ via GRADE_ORDER), price ↓), one row per dimension score ↑, then key specs: NPU TOPS ↑, platform TOPS ↑, RAM ↑, storage ↑, CPU cores ↑, weight ↓, battery ↑, root of trust (none), remote management (none), warranty std ↑. `best` = indices of the best non-null value (all ties); empty when `better: "none"` or all null. `deltas` = value − baseline value for numeric rows, else null.

- [ ] **Step 1: Failing tests** — throws `CompareError` for 1 device, 5 devices, duplicate slugs, unknown baseline; for 3 synthetic devices: price row `best` is the cheapest index, score row `best` handles ties (two equal → both indices), deltas vs baseline 0 are `[0, x, y]`, `allEqual` true when all values equal, null values never chosen as best.
- [ ] **Step 2–4:** FAIL → implement → PASS. Commit `feat(engine): comparison of 2–4 devices`.

### Task 7: Decision engine (sample rules)

**Files:** Create `src/engine/decision.ts`; Test `tests/unit/decision.test.ts`

**Interfaces — Produces:**
```ts
export type OrgType = "government" | "enterprise" | "education" | "healthcare";
export type Workload = "productivity_ai" | "local_llm" | "data_science" | "creative" | "field_mobile" | "secure_operations";
export interface Requirements { os?: ("windows" | "macos")[]; copilotPlus?: boolean; minRamGb?: number; maxWeightKg?: number; minNpuTops?: number }
export interface DecisionProfile { orgType: OrgType; fleetSize: number; workloads: Workload[]; requirements: Requirements; maxUnitPriceUsd?: number; minGrade?: GradeKey }
export interface DecisionCandidate { slug: string; name: string; os: "windows" | "macos"; priceUsd: number; spec: SpecSnapshot; evaluation: EvaluationResult }
export interface Recommendation { slug: string; rank: number; fit: number; value: number; final: number; reasons: string[]; tradeoffs: string[] }
export interface DecisionResult { weights: Record<DimensionKey, number>; ranked: Recommendation[]; excluded: { slug: string; reasons: string[] }[]; rulesApplied: string[]; sample: true }
export const DEFAULT_DECISION_CONFIG: { baseWeights: Record<OrgType, Record<DimensionKey, number>>; workloadBoosts: Record<Workload, Partial<Record<DimensionKey, number>>>; fitShare: number; valueShare: number };
export function meetsRequirements(c: DecisionCandidate, p: Pick<DecisionProfile, "requirements" | "maxUnitPriceUsd" | "minGrade">): string[];   // returns exclusion reasons ([] = eligible); procurement reuses it
export function profileWeights(p: DecisionProfile, cfg?): Record<DimensionKey, number>; // integer %, sum exactly 100 (largest-remainder rounding)
export function recommend(p: DecisionProfile, candidates: DecisionCandidate[], cfg = DEFAULT_DECISION_CONFIG): DecisionResult;
```
Config values: baseWeights government {hardware 15, ai 20, security 35, manageability 20, usability 10}; enterprise {25, 30, 20, 15, 10}; education {20, 20, 15, 15, 30}; healthcare {15, 20, 35, 15, 15}. Boosts: productivity_ai {ai 5}; local_llm {ai 15, hardware 5}; data_science {hardware 10, ai 5}; creative {hardware 10}; field_mobile {usability 10}; secure_operations {security 10, manageability 5}. fitShare 0.8, valueShare 0.2.
Algorithm: fit = Σ weight × dimension score / 100 (1 dp); valueRaw = fit / priceUsd; value = 100 × valueRaw / max(valueRaw over eligible) (1 dp); final = round1(0.8 fit + 0.2 value); sort final desc, then price asc, then slug. Reasons: the two dimensions where the device most exceeds the eligible average ("Security 92.0 — 6.1 above shortlist average"), plus budget headroom when `maxUnitPriceUsd` set ("US$250 under the unit budget"). Trade-offs: dimensions ≥ 5 points below average; data gaps. Exclusion reasons are plain sentences, e.g. `"Grade Silver is below the required Gold"`, `"Price US$2,249 exceeds the US$2,000 unit budget"`, `"macOS not allowed by requirements"`.

- [ ] **Step 1: Failing tests** — `profileWeights` sums to 100 for every orgType × every single workload and for all workloads at once; government weights security highest; a candidate over budget is excluded with the price reason; a candidate below `minGrade` excluded with the grade reason; with two otherwise-equal candidates the cheaper ranks first; ranks are 1..n contiguous; `sample` is true; empty candidate list → `ranked: []` without throwing.
- [ ] **Step 2–4:** FAIL → implement → PASS. Commit `feat(engine): sample rule-based decision engine`.

### Task 8: Procurement engine and TCO assumptions

**Files:** Create `src/engine/procurement.ts`, `src/engine/assumptions/tco-2026.ts`; Test `tests/unit/procurement.test.ts`

**Interfaces — Produces:**
```ts
export interface TcoAssumptions { version: string; mgmtCostPerDeviceYearUsd: Record<RemoteMgmtTier, number>; energyPriceUsdPerKwh: number; usageHoursPerYear: number; avgPowerWatts: Record<DeviceCategory, number>; extendedWarrantyPctPerYear: number }
export const TCO_2026: TcoAssumptions; // version "2026.1"; mgmt {intel_vpro_enterprise 95, amd_pro 105, qualcomm_business 120, apple_mdm 110, basic 160}; energy 0.17; hours 2000; watts {ai_laptop 9, ai_2in1 8, ai_workstation 25, ai_desktop 35}; extended warranty 8 (% of unit price per extra year)
export interface ProcurementInput { quantity: number; budgetUsd: number; horizonYears: number; minGrade?: GradeKey; requirements: Requirements; extendedWarranty: boolean; assumptions?: Partial<TcoAssumptions> }
export interface ProcurementLine { slug: string; name: string; grade: GradeKey; score: number; unitPriceUsd: number; acquisitionUsd: number; warrantyUsd: number; managementUsd: number; energyUsd: number; tcoUsd: number; tcoPerDeviceYearUsd: number; withinBudget: boolean; budgetDeltaUsd: number; affordableUnits: number; valueIndex: number }
export interface ProcurementResult { lines: ProcurementLine[]; excluded: { slug: string; reasons: string[] }[]; assumptions: TcoAssumptions; bestValueSlug: string | null; withinBudgetCount: number }
export function analyzeProcurement(input: ProcurementInput, candidates: DecisionCandidate[]): ProcurementResult;
```
Formulas (whole USD, Math.round at each line item): acquisition = unit × qty; warranty = extendedWarranty ? round(unit × pct/100 × max(0, min(horizon, warrantyMaxYears ?? horizon) − (warrantyStdYears ?? 1)) × qty) : 0; management = mgmt[tier ?? "basic"] × horizon × qty; energy = round(watts × hours / 1000 × price × horizon × qty); tco = sum; tcoPerDeviceYear = round(tco / qty / horizon); withinBudget = acquisition + warranty ≤ budget; budgetDelta = budget − (acquisition + warranty); affordableUnits = floor(budget / (unit + per-unit warranty)); valueIndex = round1(100 × (score / tcoPerDeviceYear) / max over lines). Sort lines by valueIndex desc; `bestValueSlug` = best line within budget, else null. Eligibility reuses `meetsRequirements` with `minGrade`.

- [ ] **Step 1: Failing tests** — hand-computed line for unit US$2,000, qty 100, horizon 4, std warranty 3, max 5, tier qualcomm_business, category ai_laptop, extended warranty on: acquisition 200000, warranty 16000, management 48000, energy 1224, tco 265224, tcoPerDeviceYear 663; budget 150000 → withinBudget false, budgetDelta −66000, affordableUnits 69; quantity 0 rejected by throwing `RangeError`; budget 1000 with unit 2000 → affordableUnits 0; assumptions override (`energyPriceUsdPerKwh: 0`) yields energy 0.
- [ ] **Step 2–4:** FAIL → implement → PASS. Commit `feat(engine): procurement budget fit and TCO with labelled assumptions`.

### Task 9: Database schema, client and migrations

**Files:**
- Create: `src/server/db/schema.ts`, `src/server/db/client.ts`, `src/server/db/migrate.ts`, `drizzle.config.ts`, `scripts/migrate.ts`, `drizzle/*` (generated)
- Test: `tests/integration/db.test.ts`

**Schema (Drizzle, snake_case columns, uuid PKs `defaultRandom()`, `timestamptz` defaults now()):** tables and columns exactly as spec §6, plus `device_specs` columns matching every `SpecSnapshot` field (camelCase in TS ↔ snake_case in SQL) and extra descriptive columns `soc, cpu_threads, gpu, gpu_tops, ram_max_gb, storage_type, display, battery_wh, os_name, source_urls text[], confidence text`. pgEnums: `device_category`, `grade`, `evidence_type`, `evidence_status` (submitted, pending, verified, rejected), `verifier` (manufacturer, lab, name_standard), `evaluation_status` (completed, superseded), `certificate_status` (active, superseded, revoked), `org_type`, `framework_status` (draft, active, retired). Indexes: `devices.slug` unique, `evaluations (device_id, created_at desc)`, `certificates.code` unique, `evidence (device_id)`, unique `frameworks (code, version)`. FK `on delete cascade` from specs/evidence/evaluations/dimension_scores to their parent.

**Interfaces — Produces:**
```ts
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;   // from drizzle-orm/pg-core
export async function getDb(): Promise<Db>;          // singleton on globalThis; DATABASE_URL → postgres-js (prepare:false for Supabase pooler); else PGlite at PGLITE_DIR, or in-memory when PGLITE_DIR="memory" or on Vercel without DATABASE_URL; first call migrates and, if `devices` is empty, seeds (Task 10)
export async function createTestDb(): Promise<Db>;   // fresh in-memory PGlite, migrated + seeded, not cached
export async function migrateDb(db: Db, driver: "pglite" | "postgres"): Promise<void>;
export function dbMode(): "postgres" | "pglite-file" | "pglite-memory";
```

- [ ] **Step 1:** Write schema; `npm run db:generate` → creates `drizzle/0000_*.sql`.
- [ ] **Step 2: Failing test** `tests/integration/db.test.ts`: a fresh in-memory PGlite + `migrateDb` → `select count(*) from devices` = 0 (before seeding; call migrate directly, not `createTestDb`); inserting two devices with the same slug throws.
- [ ] **Step 3:** Implement `client.ts`/`migrate.ts`; `scripts/migrate.ts` runs `migrateDb` against `DATABASE_URL`.
- [ ] **Step 4:** Run → PASS. Commit `feat(db): Postgres schema, migrations, PGlite/Supabase client`.

### Task 10: Real-device seed data, evidence and demo reset

**Files:**
- Create: `src/server/db/seed/devices.data.ts`, `src/server/db/seed/evidence.data.ts`, `src/server/db/seed/index.ts`, `scripts/seed.ts`
- Test: `tests/integration/seed.test.ts`

**Data source:** research file `devices-research.json` (scratchpad) mapped by hand into typed `SeedDevice[]` (vendor, device, spec incl. `sourceUrls`, `confidence`). Map free-text fields to enums: TPM/Pluton → `rootOfTrust`; vPro Enterprise / AMD PRO / Snapdragon / Apple → `remoteMgmt`; Copilot+ → `aiPlatform: "copilot_plus"`, Apple → `"apple_intelligence"`; GPU → `gpuClass`. Exclude devices whose class v1.0 does not target (e.g. GPU-only AI systems without an NPU) and note them in `docs/METHODOLOGY.md` as v1.1 scope.
Evidence per device: `spec_sheet` (url = manufacturer spec page, verified by manufacturer), `security_attestation` and `npu_benchmark` (title prefixed "Demo evidence —", url null). Statuses chosen after a dry-run evaluation so the seeded set shows: ≥ 1 Platinum, several Gold, ≥ 1 "Gold range but awarded Silver (benchmark pending)" device — use the HP EliteBook Ultra G1q if its score lands in the Gold range, otherwise the highest-scoring Snapdragon device — ≥ 1 NPU-gated device, ≥ 1 Standard.

**Interfaces — Produces:**
```ts
export async function seedDatabase(db: Db): Promise<{ devices: number; evaluations: number }>; // vendors, devices, specs, evidence, NSF 1.0 framework (status active, checksum), one evaluation per device via runEvaluation (Task 11)
export async function resetDemoData(db: Db): Promise<void>;  // truncate all tables (cascade) then seedDatabase
```

- [ ] **Step 1: Failing test** with `createTestDb()`: device count between 10 and 20; every device has a spec row with non-empty `sourceUrls` and a completed evaluation; set of awarded grades has ≥ 4 distinct values; at least one device has `scoreBand !== awardedGrade`; exactly one active framework `NSF 1.0` whose stored checksum equals `frameworkChecksum(NSF_1_0)`; `resetDemoData` after deleting a device restores the count.
- [ ] **Step 2–4:** FAIL → implement → PASS (Task 11's `runEvaluation` must exist; execute Task 11 Step 3 for evaluations first if needed). Commit `feat(db): seed 10–20 real AI devices with sourced specs and demo evidence`.

### Task 11: Core services — devices, evaluations, evidence, certificates, dashboard

**Files:**
- Create: `src/server/services/devices.ts`, `evaluations.ts`, `evidence.ts`, `certificates.ts`, `dashboard.ts`, `src/server/services/mappers.ts`
- Test: `tests/integration/services.test.ts`

**Interfaces — Produces:**
```ts
// mappers.ts
export function toSpecSnapshot(row: typeof deviceSpecs.$inferSelect, category: DeviceCategory): SpecSnapshot;
export function toEvidenceLevels(rows: (typeof evidence.$inferSelect)[]): EvidenceLevels; // verified+lab|name_standard → lab; verified+manufacturer → manufacturer; submitted|pending → submitted; rejected/absent → none (best level per type)
// devices.ts
export interface DeviceSummary { slug: string; name: string; vendor: string; category: DeviceCategory; priceUsd: number; npuTops: number | null; ramGb: number | null; score: number | null; scoreBand: GradeKey | null; awardedGrade: GradeKey | null; certificateCode: string | null }
export interface DeviceDetail extends DeviceSummary { model: string; os: string; releaseYear: number; priceDate: string; priceSourceUrl: string | null; spec: SpecSnapshot & Record<string, unknown>; evidence: EvidenceRow[]; evaluation: (EvaluationResult & { id: string; createdAt: string }) | null; certificate: CertificateView | null }
export async function listDevices(db: Db, f?: { category?: DeviceCategory; grade?: GradeKey; q?: string }): Promise<DeviceSummary[]>;
export async function getDevice(db: Db, slug: string): Promise<DeviceDetail | null>;
// evaluations.ts
export async function runEvaluation(db: Db, slug: string): Promise<{ evaluation: EvaluationResult & { id: string }; previousGrade: GradeKey | null; gradeChanged: boolean }>; // supersedes prior evaluation, writes dimension_scores, supersedes active certificate if awarded grade differs
export async function getEvaluation(db: Db, id: string): Promise<(EvaluationResult & { id: string; deviceSlug: string; createdAt: string }) | null>;
// evidence.ts
export async function updateEvidence(db: Db, id: string, patch: { status: "submitted" | "pending" | "verified" | "rejected"; verifiedBy?: "manufacturer" | "lab" | "name_standard" }): Promise<{ evidence: EvidenceRow; reevaluation: Awaited<ReturnType<typeof runEvaluation>> }>; // verified requires verifiedBy
// certificates.ts
export interface CertificateView { code: string; grade: GradeKey; score: number; issuedAt: string; expiresAt: string; status: "active" | "superseded" | "revoked"; fingerprint: string; payload: CertificatePayload }
export async function issueCertificate(db: Db, slug: string, today?: string): Promise<CertificateView>;  // throws NotCertifiableError when grade is basic; supersedes existing active certificate; logs certificate_events
export async function verifyCertificateByCode(db: Db, code: string, today?: string): Promise<{ state: CertificateState; certificate: CertificateView | null; device: { slug: string; name: string } | null }>; // logs verified_lookup
export async function revokeCertificate(db: Db, code: string, reason: string): Promise<CertificateView>;
// dashboard.ts
export async function getDashboard(db: Db): Promise<{ deviceCount: number; evaluatedCount: number; activeCertificates: number; gradeDistribution: Record<GradeKey, number>; heldBackCount: number; averageScore: number; recentActivity: { at: string; kind: string; text: string }[]; framework: { code: string; version: string; checksum: string; sample: boolean } }>;
```

- [ ] **Step 1: Failing tests** (`createTestDb()` per describe block):
  - the seeded held-back device: `getDevice` → `scoreBand !== awardedGrade`; verifying its pending `npu_benchmark` via `updateEvidence(..., { status: "verified", verifiedBy: "manufacturer" })` → `reevaluation.gradeChanged === true`, new awarded grade equals the old score band.
  - `issueCertificate` → code matches `/^NS-\d{4}-\d{4}-[0-9A-F]{4}$/`, `verifyCertificateByCode` → `valid`; lower-case + padded code still → `valid`; unknown code → `not_found`.
  - issue, then `updateEvidence` to `rejected` on that device's spec sheet → certificate status `superseded`, verify → `superseded`.
  - tamper: update the stored payload `score` directly in SQL → verify → `tampered`.
  - expiry: verify with `today = "2099-01-01"` → `expired`.
  - Basic device: `issueCertificate` rejects with `NotCertifiableError`.
  - `getDashboard().gradeDistribution` values sum to `deviceCount`.
  - `updateEvidence` with `status: "verified"` and no `verifiedBy` → throws `ValidationError`.
- [ ] **Step 2–4:** FAIL → implement → PASS. Commit `feat(server): device, evaluation, evidence, certificate and dashboard services`.

### Task 12: Analysis services — compare, recommend, procurement over the database

**Files:** Create `src/server/services/analysis.ts`; Test `tests/integration/analysis.test.ts`

**Interfaces — Produces:**
```ts
export async function loadCandidates(db: Db, slugs?: string[]): Promise<DecisionCandidate[]>; // os derived from os column ("macOS…" → macos)
export async function compareBySlugs(db: Db, slugs: string[], baselineSlug?: string): Promise<Comparison>; // unknown slug → CompareError("Unknown device: <slug>")
export async function recommendForProfile(db: Db, profile: DecisionProfile): Promise<DecisionResult & { devices: Record<string, { name: string; priceUsd: number; grade: GradeKey }> }>; // stores recommendation_runs
export async function analyzeProcurementRequest(db: Db, req: ProcurementInput & { title: string; organization: string; orgType: OrgType }): Promise<ProcurementResult & { id: string }>; // stores procurement_requests with result
```
- [ ] **Step 1: Failing tests** — compare 4 seeded slugs returns 4 devices and ≥ 15 rows; unknown slug rejects with `CompareError`; a government profile with `minGrade: "gold"` excludes every non-Gold/Platinum device; procurement for 50 units / US$100,000 returns lines sorted by valueIndex and persists a row retrievable by id.
- [ ] **Step 2–4:** FAIL → implement → PASS. Commit `feat(server): comparison, recommendation and procurement services`.

### Task 13: REST API `/api/v1`

**Files:**
- Create: `src/server/http.ts`, `src/server/validation.ts`, and route handlers:
  `src/app/api/v1/devices/route.ts` (GET), `devices/[slug]/route.ts` (GET), `devices/[slug]/evidence/route.ts` (GET), `frameworks/active/route.ts` (GET), `evaluations/route.ts` (POST `{ slug }`), `evaluations/[id]/route.ts` (GET), `evidence/[id]/route.ts` (PATCH), `certificates/route.ts` (POST `{ slug }`), `certificates/[code]/verify/route.ts` (GET), `certificates/[code]/revoke/route.ts` (POST `{ reason }`), `compare/route.ts` (POST `{ slugs, baselineSlug? }`), `recommendations/route.ts` (POST profile), `procurement/analyze/route.ts` (POST), `demo/reset/route.ts` (POST), `health/route.ts` (GET `{ ok, dbMode, framework }`)
- Test: `tests/integration/api.test.ts`

**Interfaces — Produces (`http.ts`):**
```ts
export class ApiError extends Error { constructor(public status: number, public code: string, message: string, public details?: unknown) }
export function route<T>(fn: (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<T>, opts?: { write?: boolean }): (req: Request, ctx: any) => Promise<Response>;
// success → 200 JSON { data }; ZodError → 400 { error: { code: "invalid_request", message, details } }; CompareError/ValidationError → 400; NotCertifiableError → 409 "not_certifiable"; not found → 404 "not_found"; write && DEMO_PASSCODE set && header x-demo-passcode mismatch → 401 "passcode_required"; anything else → 500 "internal" (message hidden, logged)
```
Zod schemas in `validation.ts` mirror engine inputs: `slugs` array 2–4 unique strings; `quantity` int 1–100000; `budgetUsd` int ≥ 1; `horizonYears` int 1–6; enums from engine types.

- [ ] **Step 1: Failing tests** (set `PGLITE_DIR=memory` in the test file; call exported handlers with `new Request(...)`): GET devices → 200 and `data.length` 10–20; GET unknown slug → 404 `not_found`; POST compare with 1 slug → 400 `invalid_request`; POST compare with 5 → 400; POST procurement with `quantity: 0` → 400; GET verify for `"  ns-0000-0000-zzzz "` → 200 `{ data: { state: "not_found" } }`; with `DEMO_PASSCODE=demo` POST certificates without header → 401, with header → 200; POST certificates for a Basic device → 409.
- [ ] **Step 2–4:** FAIL → implement → PASS. Commit `feat(api): versioned REST API with validation, error envelope and demo passcode`.

### Task 14: PDF reports

**Files:**
- Create: `src/server/reports/theme.ts`, `components.tsx`, `evaluation-report.tsx`, `comparison-report.tsx`, `procurement-report.tsx`, `certificate-document.tsx`, `render.ts`; route `src/app/api/v1/reports/[kind]/route.ts` (GET: `evaluation?slug=`, `comparison?slugs=a,b,c`, `procurement?id=`, `certificate?code=`)
- Test: `tests/integration/reports.test.ts`

**Interfaces — Produces (`render.ts`):**
```ts
export async function renderEvaluationReport(db: Db, slug: string): Promise<{ pdf: Buffer; filename: string }>;   // "name-standard-evaluation-<slug>-<yyyy-mm-dd>.pdf"
export async function renderComparisonReport(db: Db, slugs: string[]): Promise<{ pdf: Buffer; filename: string }>;
export async function renderProcurementReport(db: Db, id: string): Promise<{ pdf: Buffer; filename: string }>;
export async function renderCertificate(db: Db, code: string): Promise<{ pdf: Buffer; filename: string }>;
```
Content: evaluation — device + specs with sources, score, score band, awarded grade, held-back reasons, next-grade path, dimension table with criteria trace, evidence list, framework version + checksum, input hash. Comparison — aligned rows with best values marked. Procurement — inputs, ranked lines, budget fit, **Assumptions** section listing every `TcoAssumptions` value and version. Certificate — wordmark, grade, score, device, code, fingerprint, validity, QR (via `qrcode` → PNG data URL) to `${PUBLIC_BASE_URL}/verify/<code>`, `SPECIMEN_NOTICE`. Each render inserts a `report_log` row with the PDF's sha256. Fonts: register the brand typefaces chosen in Plan 2; until then Helvetica. Response headers: `content-type: application/pdf`, `content-disposition: attachment; filename="…"`.

- [ ] **Step 1: Failing tests** — each renderer returns a Buffer starting with `%PDF-` and longer than 2,000 bytes; `report_log` row count increases by 4; GET `/api/v1/reports/certificate?code=NOPE` → 404.
- [ ] **Step 2–4:** FAIL → implement → PASS. Commit `feat(reports): evaluation, comparison, procurement and certificate PDFs`.

### Task 15: Technical documentation

**Files:** Create `README.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/API.md`, `docs/METHODOLOGY.md`, `docs/TESTING.md`, `docs/DEPLOYMENT.md`

- [ ] **Step 1:** `ARCHITECTURE.md` — layer diagram (Mermaid), request flow for "verify evidence → re-grade → certificate superseded", DB driver selection, design decisions with rationale (framework-as-data, snapshots, integer rounding, PGlite fallback).
- [ ] **Step 2:** `DATABASE.md` — Mermaid ER diagram generated from `schema.ts` tables/relations, table-by-table column reference, enums, indexes, migration workflow.
- [ ] **Step 3:** `API.md` — every endpoint: method, path, auth (passcode for writes), request schema, response example (captured from the running app), error codes table.
- [ ] **Step 4:** `METHODOLOGY.md` — NSF v1.0 full criteria and grade tables (generated by `scripts/print-framework.ts` from `NSF_1_0` so docs cannot drift), normalizer formulas, rounding rule, missing/not-applicable policy, score vs grade rule with the worked 84.2 example, decision-engine weights and formula (marked sample), TCO formulas and assumptions, how to publish v1.1.
- [ ] **Step 5:** `TESTING.md` — how to run; paste `npm test` summary and coverage table (`vitest run --coverage`), list of what each suite proves. `DEPLOYMENT.md` — local zero-config, Supabase (pooled URL, `prepare: false`), Vercel env vars, migrate/seed, demo reset, passcode.
- [ ] **Step 6:** Commit `docs: architecture, database, API, methodology, testing, deployment`.
