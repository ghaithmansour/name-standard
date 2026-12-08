# Database

Postgres, accessed through Drizzle ORM. The schema is defined in `src/server/db/schema.ts`, and SQL migrations are generated into `drizzle/`. The same migrations run on Supabase (production) and on PGlite (local development and tests).

## Entity relationships

```mermaid
erDiagram
  vendors ||--o{ devices : makes
  devices ||--|| device_specs : "has"
  devices ||--o{ evidence : "is supported by"
  devices ||--o{ evaluations : "is evaluated in"
  frameworks ||--o{ evaluations : "rules for"
  evaluations ||--|{ dimension_scores : "breaks down into"
  evaluations ||--o{ certificates : "backs"
  devices ||--o{ certificates : "holds"
  certificates ||--o{ certificate_events : "history"
  devices ||--o{ activity_log : "appears in"
  staff_users ||--o{ staff_sessions : "signs in with"
  staff_users ||--o{ activity_log : "acts in"
  staff_users ||--o{ certificate_events : "acts in"

  vendors {
    uuid id PK
    text slug UK
    text name
    text country
    text website
  }
  devices {
    uuid id PK
    text slug UK
    uuid vendor_id FK
    text name
    text model
    device_category category
    int release_year
    text os
    int price_usd
    text price_date
    text price_source_url
    timestamptz archived_at
  }
  device_specs {
    uuid device_id PK,FK
    text soc
    int cpu_cores
    float npu_tops
    float platform_tops
    int ram_gb
    text root_of_trust
    bool secure_boot
    text remote_mgmt
    int warranty_std_years
    text_array source_urls
    text confidence
  }
  frameworks {
    uuid id PK
    text code
    text version
    framework_status status
    jsonb definition
    text checksum
    timestamptz published_at "null while a draft"
  }
  evidence {
    uuid id PK
    uuid device_id FK
    evidence_type type
    text title
    text url
    evidence_status status
    verifier verified_by
    bool demo
  }
  evaluations {
    uuid id PK
    uuid device_id FK
    uuid framework_id FK
    evaluation_status status
    numeric total_score
    grade score_band
    grade awarded_grade
    jsonb input_snapshot
    text input_hash
    jsonb result
  }
  dimension_scores {
    uuid evaluation_id PK,FK
    text dimension_key PK
    int weight
    numeric score
    numeric contribution
  }
  certificates {
    uuid id PK
    text code UK
    uuid evaluation_id FK
    uuid device_id FK
    grade grade
    numeric score
    date issued_at
    date expires_at
    certificate_status status
    text fingerprint
    jsonb payload
  }
  certificate_events {
    uuid id PK
    uuid certificate_id FK
    text kind
    timestamptz at
    text detail
    uuid actor_id FK
  }
  procurement_requests {
    uuid id PK
    text title
    org_type org_type
    int quantity
    int budget_usd
    int horizon_years
    jsonb input
    jsonb result
  }
  recommendation_runs {
    uuid id PK
    jsonb profile
    jsonb result
  }
  report_log {
    uuid id PK
    text kind
    jsonb subject
    text sha256
  }
  activity_log {
    uuid id PK
    timestamptz at
    text kind
    text text
    uuid device_id FK
    uuid actor_id FK
  }
  staff_users {
    uuid id PK
    text username UK
    text display_name
    text password_hash
    bool must_change_password
    timestamptz disabled_at
    int failed_logins
    timestamptz locked_until
    timestamptz last_login_at
    uuid created_by FK
  }
  staff_sessions {
    uuid id PK
    text token_hash UK
    uuid user_id FK
    timestamptz expires_at
    timestamptz last_seen_at
  }
```

## Tables

| Table | Purpose | Notes |
|---|---|---|
| `vendors` | Manufacturers | `slug` unique |
| `devices` | Catalogue entry: model, category, OS, indicative price with date and source | `slug` unique; index on `category`; `archived_at` is set for archived devices (never deleted) |
| `device_specs` | One row per device. Typed columns for every value the framework scores, plus descriptive fields (SoC, GPU, display, battery test) | `source_urls text[]` is required; `confidence` high, medium or low |
| `frameworks` | Versioned evaluation frameworks; `definition` holds the full rules as JSON | Unique `(code, version)`; exactly one `active` and at most one `draft`; `published_at` is null until published |
| `evidence` | Spec sheets, security attestations and NPU benchmarks per device, with status and verifier | `demo = true` marks illustrative records |
| `evaluations` | Every evaluation run: input snapshot, input hash, full result trace, score band and awarded grade | Status `completed` or `superseded`; index `(device_id, created_at desc)` |
| `dimension_scores` | Normalised per-dimension results for querying and analytics | PK `(evaluation_id, dimension_key)` |
| `certificates` | Issued certificates with payload and SHA-256 fingerprint | `code` unique; status `active`, `superseded` or `revoked` |
| `certificate_events` | Certificate history: issued, superseded, revoked, verified_lookup | Cascades with the certificate; `actor_id` names the staff member, null for the system |
| `procurement_requests` | Each procurement analysis: inputs and the full result | Used to regenerate PDFs |
| `recommendation_runs` | Each decision-engine run: profile and result | Audit of recommendations |
| `report_log` | Every generated PDF, with the SHA-256 of its bytes | Report integrity trail |
| `activity_log` | Human-readable audit trail shown on the dashboard and in admin | Index on `at desc`; `actor_id` names the staff member (set null if the account is removed), null for the system or seed. The text never names the staff member. The public overview leaves out kinds `staff` and `framework_draft` (draft started or discarded) |
| `staff_users` | Staff accounts: scrypt password hash, must-change flag, disabled flag, failed-login count and lockout time | `username` unique, stored lower-case; `created_by` references the staff member who added it |
| `staff_sessions` | Sign-in sessions | `token_hash` is the SHA-256 of the cookie token, which is never stored; unique; cascades with the user |

## Enumerations

| Enum | Values |
|---|---|
| `device_category` | ai_laptop, ai_workstation, ai_desktop, ai_2in1 |
| `grade` | platinum, gold, silver, standard, basic |
| `evidence_type` | spec_sheet, security_attestation, npu_benchmark |
| `evidence_status` | submitted, pending, verified, rejected |
| `verifier` | manufacturer, lab, name_standard |
| `evaluation_status` | completed, superseded |
| `certificate_status` | active, superseded, revoked (expiry is computed from `expires_at`) |
| `org_type` | government, enterprise, education, healthcare |
| `framework_status` | draft, active, retired |

## Integrity rules

- Deleting a device cascades to its specs, evidence, evaluations, dimension scores, certificates and activity. Vendors and frameworks are referenced without cascade.
- Each device has at most one `completed` evaluation and at most one `active` certificate, and only one framework is `active`. Partial unique indexes enforce this (`evaluations_one_completed_per_device`, `certificates_one_active_per_device`, `frameworks_one_active`). `runEvaluation` and `issueCertificate` lock the device row (`SELECT … FOR UPDATE`), so concurrent requests queue rather than collide. `runEvaluation` reads the active framework after taking that lock, so an evaluation that queued behind a publish uses the version just published. Creating a device and restoring an archived one hold a share lock on the active framework row (`FOR SHARE`), so a publish in flight and that write wait for each other instead of missing each other.
- On a re-evaluation, each `active` certificate for the device is re-judged under its own framework version with the device's new inputs. It becomes `superseded`, with a `certificate_events` record, only if its grade under that version changed; a grade change under the active version alone supersedes nothing.
- Issuing a certificate supersedes the device's previous active certificate in the same transaction.
- The certificate columns `code`, `grade`, `score`, `issued_at` and `expires_at` are indexed copies of the sealed payload. Verification reports `tampered` if any copy disagrees with the payload, and the displayed values always come from the payload.
- A device is archived (`archived_at`), never deleted through the product. Its evaluations and certificates remain, so certificates stay verifiable. Restoring a device whose evaluation is under an older framework version re-evaluates it under the active version in the same transaction.
- `frameworks_one_draft` allows at most one `draft` framework. A draft has no `published_at`; publishing sets it. Published and retired definitions are never edited.
- A certificate is judged under the framework version it was issued under. Re-evaluating a device after its own data changes supersedes a certificate only if its grade under that certificate's own version would change; publishing a new version never supersedes.
- `staff_users` and `staff_sessions` are never touched by the demo reset.
- Monetary values are whole US dollars (`integer`). Scores are `numeric(5,1)`; contributions are `numeric(6,2)`.

## Migrations

```bash
npm run db:generate   # after editing schema.ts: writes drizzle/NNNN_*.sql
npm run db:migrate    # applies pending migrations to DATABASE_URL (or the embedded DB)
```

Migration `0002_staff_admin.sql` adds `staff_users` and `staff_sessions`; `devices.archived_at`; `actor_id` on `activity_log` and `certificate_events` (both `ON DELETE SET NULL`); makes `frameworks.published_at` nullable with no default; and creates the partial unique index `frameworks_one_draft`. It changes no existing rows. Run it against Supabase before deploying the code that needs it.

Embedded databases migrate themselves on first connection. Supabase is migrated explicitly, so concurrent serverless cold starts never race on DDL.

## Seed data

- `data/devices-research.json`: 18 researched devices with sources and confidence notes. `scripts/import-devices.ts` maps free-text research fields to the scored enumerations and writes `src/server/db/seed/devices.data.ts`.
- 17 devices are seeded. The NVIDIA DGX Spark is excluded because it has no NPU: GPU-class AI systems are out of scope for NSF v1.0 and planned for a v1.1 criteria set.
- `src/server/db/seed/evidence.data.ts` sets evidence states so the catalogue shows every part of the grading mechanism. See `docs/METHODOLOGY.md` for the resulting grades.
- `npm run db:seed` seeds an empty database; `npm run db:seed -- --reset` or `POST /api/v1/demo/reset` (only with `ALLOW_DEMO_RESET=1`) truncates the catalogue tables and reloads. Staff accounts and sessions are kept.
