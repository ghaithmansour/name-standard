# Name Standard — AI Device Intelligence Platform (MVP) — Design

Status: approved direction (2026-12-04); visual direction pending selection from `design/concepts/`.

## 1. Intent

Name Standard's first independent product: a working platform that evaluates AI PCs and AI devices
against a published, versioned standard, grades and certifies them, compares them, recommends them
to government and enterprise buyers, and produces procurement-grade PDF reports.

It must be demonstrable to prospective government/enterprise customers and to investors within a
7-day build. It is **not** a visual prototype: evaluation, comparison, recommendation, certification
and reporting must compute real results from real data.

### Why
- Buyers today compare spec sheets; Name Standard sells *evidence-led, comparable, auditable* grades.
- The demo has to prove the mechanism: data → standardized evaluation → grade → certificate → decision → procurement report.

### Success looks like
- A presenter can, live: open a real device, run its evaluation, see *why* it got its grade, verify a
  pending evidence item, watch the grade change, issue a certificate, verify it publicly by ID/QR,
  compare it with three rivals, get a recommendation for a government profile, and download PDFs.
- Every number on screen can be traced to its inputs and the framework version that produced it.

## 2. Goals, non-goals, anti-goals

Goals
1. Dashboard — platform overview, evaluation pipeline and activity.
2. Device Intelligence — database of 18 real AI devices with typed specs and sources.
3. Evaluation Engine — framework-as-data, deterministic automated scoring with full trace.
4. Comparison Engine — up to 4 devices, aligned specs, dimension deltas, winners per row.
5. Decision Engine — profile-driven recommendations for government/enterprise (sample rules, labelled).
6. Certification — evidence management, verification status, grade gates, certificate issuance + public verification (sample criteria, labelled).
7. Procurement — requirement builder, eligibility, budget fit, multi-year TCO.
8. Report Center — evaluation, comparison, procurement and certificate PDFs.
9. Documentation — architecture, schema, API, methodology, testing, deployment.

Non-goals (MVP)
- Authentication / multi-tenancy (single demo workspace; an "acting as" role label only).
- Real lab benchmark ingestion; real file storage for evidence (evidence = metadata + URL + hash).
- LLM-driven recommendations; payments; Arabic/RTL (noted as a likely next phase for GCC government buyers).

Anti-goals (would be failure even if it "works")
- Looking like a generic SaaS template or the reference site.
- Scores that cannot be explained, or a grade shown without the reason for it.
- Rules hard-coded in components (real criteria must drop in later as a new framework version).
- Fabricated device specs presented as fact — every spec carries a source; prices labelled indicative.

## 3. Constraints
- Stack recommended by brief: Next.js + TypeScript, Supabase Postgres, Tailwind, Next.js API, GitHub, Vercel.
- Environment: no Docker, Supabase CLI or `gh` locally; no Supabase/Vercel credentials yet.
- 7 calendar days.

## 4. Approaches considered

| | Approach | Trade-off | Verdict |
|---|---|---|---|
| A | Next.js full-stack; Postgres via Drizzle ORM; Supabase in production, embedded PGlite (Postgres-in-WASM) locally and in tests | Zero-setup local run and real-Postgres tests today; one `DATABASE_URL` switches to Supabase. Two drivers to wire behind one interface. | **Chosen** |
| B | Next.js + `supabase-js` client directly | Gets Supabase auth/RLS for free later, but nothing runs or tests until a Supabase project exists; ties domain code to the SDK. | Rejected for now |
| C | Separate API service (NestJS/FastAPI) + Next.js frontend | Cleaner service boundary but two deployables, slower in 7 days, no demo benefit. | Rejected |

## 5. Architecture

```
Browser ──► Next.js App Router (RSC pages, client islands)
              │                    │
              │ server components  │ fetch /api/v1/*
              ▼                    ▼
        Application services (src/server/services)  ◄── Zod-validated route handlers (src/app/api/v1)
              │
              ├── Domain engines — pure, deterministic, no I/O (src/engine)
              │     evaluation · grading · comparison · decision · procurement · certificate-hash
              │
              ├── Report renderer (@react-pdf/renderer) (src/server/reports)
              │
              └── Repository layer (Drizzle) (src/server/db)
                        │
                        ├── PGlite (local file ./.data, tests in-memory)
                        └── Supabase Postgres (production, via DATABASE_URL)
```

Principles
- **Engines are pure functions** of (inputs, framework) → result + trace. All business logic is unit-testable without a DB.
- **Framework-as-data**: dimensions, criteria, normalization, weights, grades and gates live in a versioned JSON definition stored in `frameworks` (with checksum). Real criteria later = a new framework version.
- **Snapshots, not references**: an evaluation stores the exact input snapshot, framework version + checksum and result trace; re-running is reproducible (tested).
- **One API for UI and integrators**: pages call services directly on the server; the same services back `/api/v1` for external use and documentation.

## 6. Data model (Postgres)

Enums: `device_category` (ai_laptop, ai_workstation, ai_desktop, ai_2in1), `grade` (platinum, gold, silver, standard, basic),
`evidence_type`, `evidence_status` (submitted, pending, verified, rejected), `verifier` (manufacturer, lab, name_standard),
`evaluation_status` (completed, superseded), `certificate_status` (active, superseded, revoked, expired), `org_type`.

Tables
- `vendors` — id, slug, name, country, website.
- `devices` — id, slug, vendor_id → vendors, model, category, release_year, os, price_usd, price_date, price_source_url, summary, created_at.
- `device_specs` — device_id (PK, FK), typed columns: soc, architecture, cpu_cores, cpu_threads, cpu_max_ghz, npu_tops, gpu, gpu_tops, platform_tops, ram_gb, ram_type, ram_max_gb, storage_gb, storage_type, display, weight_kg, battery_wh, battery_life_hours, copilot_plus, tpm, pluton, secured_core, secure_boot, fingerprint, ir_camera, self_encrypting_drive, security_suite, remote_management, zero_touch, bios_remote_mgmt, mdm_supported, warranty_std_years, warranty_max_years, mil_std_810h, epeat, energy_star, tco_certified, source_urls (text[]), confidence.
- `frameworks` — id, code, version, name, status (draft/active/retired), definition (jsonb), checksum, published_at. Unique (code, version).
- `evidence` — id, device_id, type, title, issuer, url, sha256, status, verified_by, verified_at, notes, created_at.
- `evaluations` — id, device_id, framework_id, status, total_score numeric(5,1), score_band (grade), awarded_grade (grade), input_snapshot jsonb, input_hash, result jsonb (trace), created_at. Index (device_id, created_at desc).
- `dimension_scores` — evaluation_id, dimension_key, weight, score, contribution (PK evaluation_id+dimension_key) — normalized for analytics and dashboard queries.
- `certificates` — id, code (unique, `NS-YYYY-MMDD-XXXX`), evaluation_id, device_id, grade, score, framework_version, issued_at, expires_at, status, fingerprint (sha256), payload jsonb.
- `certificate_events` — id, certificate_id, kind (issued, superseded, revoked, verified_lookup), at, detail.
- `procurement_requests` — id, title, organization, org_type, quantity, budget_usd, horizon_years, requirements jsonb, result jsonb, created_at.
- `recommendation_runs` — id, profile jsonb, result jsonb, created_at.
- `report_log` — id, kind, subject jsonb, sha256, created_at.

## 7. Evaluation methodology — Name Standard Framework v1.0 (sample criteria)

Dimensions and weights: Hardware performance 30%, AI capability 30%, Security 20%, Manageability 10%, Business usability 10%.

Each dimension is a weighted set of criteria. A criterion = spec field + normalizer + params + weight within dimension.
Normalizers (all output 0–100): `linear(min,max)`, `log(min,max)` (diminishing returns, e.g. TOPS, RAM), `inverse_linear` (lower is better, e.g. weight), `boolean`,
`enum_map` (e.g. root of trust: Pluton 100, dTPM 90, fTPM 75, Secure Enclave 90), `step(thresholds)`.

- Dimension score = Σ(criterion score × criterion weight) / Σ criterion weights.
- Total = Σ(dimension score × dimension weight), computed in integer hundredths to avoid float drift, rounded half-up to 0.1.
- Missing data policy (framework setting, default `zero_and_flag`): a null spec scores 0 and is listed as a data gap in the trace.

### Score vs grade (core rule)
- **Score** (0–100) measures the device. **Score band** = grade range the score falls in.
- **Awarded grade** = highest grade whose score range is reached **and** all its gates pass. A device missing a gate is awarded the highest lower grade it fully meets.
- The result always reports: score, score band, awarded grade, gates that held it back, and what is needed for the next grade.

Sample grades (data, replaceable):

| Grade | Score | Gates |
|---|---|---|
| Platinum | 90–100 | evidence verified by lab (all required types) · NPU ≥ 40 TOPS · Security ≥ 85 · TPM 2.0 + secure boot + hardware identity protection · warranty ≥ 3 y |
| Gold | 80–89.9 | evidence verified by manufacturer or lab (all required) · NPU ≥ 40 TOPS · Security ≥ 75 · TPM 2.0 + secure boot |
| Silver | 70–79.9 | core evidence submitted (pending allowed) · NPU ≥ 16 TOPS · Security ≥ 65 |
| Standard | 60–69.9 | spec sheet on file |
| Basic | < 60 | assessment only — no certificate |

Gate types: `score_min`, `dimension_min`, `spec_min`, `spec_true`, `evidence(level, types)`, `warranty_min`.

## 8. Certification (sample flow)
Evidence items per device (spec sheet, security attestation, independent NPU benchmark, …) with status and verifier.
Changing evidence status allows re-evaluation; the demo shows a pending benchmark being verified and the device moving Silver → Gold.
Issuing requires awarded grade ≥ Standard. Certificate fingerprint = SHA-256 of canonical JSON (code, device, framework version + checksum, input hash, score, grade, issued/expiry dates).
Public `/verify/[code]` recomputes the fingerprint and reports valid / superseded / revoked / expired / tampered. QR codes point there. Re-issuing supersedes the previous certificate.

## 9. Decision engine (sample rules, labelled as such)
Profile: organisation type, fleet size, workloads, must-haves (OS, Copilot+, min RAM, max weight), per-unit budget, minimum grade.
1. Hard filter → excluded devices with explicit reasons.
2. Weight profile per org type (e.g. government emphasises security and manageability), adjusted by workloads (local LLM → AI capability & memory; field work → usability).
3. Fit = Σ profile weight × dimension score; value = fit relative to price; rank = 0.8 fit + 0.2 value (parameters in config).
4. Output ranked shortlist with reasons, trade-offs and the rule that drove each decision.

## 10. Comparison engine
2–4 devices; aligned spec rows grouped by dimension; best value per row; deltas vs a chosen baseline; dimension score overlay; "differences only" filter; PDF export.

## 11. Procurement
Inputs: quantity, total budget, horizon (years), min grade, required features. Output per eligible device: unit and total acquisition cost,
TCO over horizon (acquisition + extended-warranty uplift + management cost/yr scaled by manageability + energy estimate), budget fit (units affordable, headroom/shortfall), ranking by value. PDF report.

## 12. Reports
`@react-pdf/renderer` on the server (no headless browser, Vercel-friendly): evaluation, comparison, procurement, certificate. Each generated PDF is hashed and logged.

## 13. API (`/api/v1`, JSON, Zod-validated, uniform error envelope)
`GET /devices`, `GET /devices/{slug}`, `GET /frameworks/active`, `POST /evaluations` (run), `GET /evaluations/{id}`,
`GET /devices/{slug}/evidence`, `PATCH /evidence/{id}`, `POST /certificates`, `GET /certificates/{code}/verify`,
`POST /compare`, `POST /recommendations`, `POST /procurement/analyze`, `GET /reports/{kind}?…` (PDF).

## 14. UI
Eight modules + public certificate verification page. Visual direction chosen by the client from five concepts in `design/concepts/` (Hallmark, Passport, Die, Terrain, Label). Requirements regardless of concept: score and grade visually distinct; grades distinguishable in grayscale; WCAG AA contrast; keyboard focus; reduced-motion; responsive to 390 px.

## 15. Testing
- Unit (Vitest): normalizers, evaluation determinism and rounding, grading gates (incl. 84.2 → Silver held back by evidence), decision ranking, procurement math, certificate hashing/tamper detection.
- Integration: services + API handlers against in-memory PGlite with migrations + seed.
- E2E (Playwright): evaluate → verify evidence → re-grade → issue → verify; compare 4; procurement → PDF.
- Results recorded in `docs/TESTING.md`.

## 16. Deployment
GitHub repo (client creates remote; local repo ready). Vercel project with `DATABASE_URL` to Supabase (pooled connection), `npm run db:migrate && npm run db:seed` once. Local: `npm install && npm run dev` (PGlite auto-migrates and seeds).

## 17. Demo operation, labelling and assumptions
- **Demo safety**: write actions (verify evidence, issue/revoke certificates, reset) require a shared demo passcode when
  `DEMO_PASSCODE` is set (read-only browsing stays open). A "Reset demo data" action restores the seed state so every live demo starts clean.
- **Specimen labelling**: certificates, certificate PDFs and the public verify page carry a visible "Specimen — issued under
  sample criteria for demonstration; not a certification of the named product" mark. Seeded evidence items that are not real
  documents are labelled "demo evidence"; device specs and prices cite real public sources.
- **Procurement assumptions**: TCO parameters (management cost/device/year by manageability tier, energy price and usage profile,
  extended-warranty uplift %) are builder-chosen, stored as a versioned assumptions set, editable in the procurement form,
  and printed as an "Assumptions" section on every procurement PDF.
- **Deployment timing**: production deploy (Vercel + Supabase) is scheduled mid-build (not day 7) so pooled-connection and
  serverless issues surface early; the public verify-by-QR moment requires the hosted URL.

## 18. Calls made by the builder (reviewable)
- Grade name "Standard" kept (client may rename later; data-only change).
- Demo passcode + reset, specimen labelling and labelled TCO assumptions (section 17).
- Framework weights 30/30/20/10/10 kept familiar; criteria inside dimensions are sample.
- Device set: 18 real 2024–2025 business AI devices across Windows on Arm, x86 (Intel/AMD), Apple silicon, and one desktop AI system; prices labelled indicative with date and source.
- No auth in MVP.
