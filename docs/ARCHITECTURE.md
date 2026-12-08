# Architecture

## Overview

Name Standard is a single Next.js application. The rules that decide scores and grades are data; the engines that apply them are pure functions; and everything stateful sits behind a thin service layer over Postgres.

```mermaid
flowchart TB
  subgraph Client
    UI[Browser: App Router pages]
    EXT[External systems]
  end
  subgraph Next.js
    RSC[Server components]
    API["/api/v1 route handlers<br/>Zod validation · error envelope · staff session"]
    SVC["Application services<br/>devices · catalogue · criteria · evaluations · evidence<br/>certificates · analysis · dashboard · staff auth"]
    ENG["Domain engines (pure, no I/O)<br/>evaluate · grading · certificate<br/>compare · decision · procurement"]
    PDF["Report renderer<br/>@react-pdf/renderer"]
    FW[("Framework definition<br/>NSF v1.0 (data)")]
  end
  subgraph Data
    PG[(Postgres: Supabase)]
    LITE[(PGlite: embedded Postgres)]
  end
  UI --> RSC --> SVC
  UI --> API
  EXT --> API --> SVC
  SVC --> ENG
  SVC --> PDF
  FW -. stored in frameworks table .-> SVC
  SVC -->|Drizzle ORM| PG
  SVC -->|Drizzle ORM| LITE
```

## Layers

| Layer | Location | Responsibility | Depends on |
|---|---|---|---|
| Engines | `src/engine` | Scoring, grading, certificate integrity, comparison, recommendation, procurement maths. Deterministic, synchronous, no I/O. | nothing |
| Framework data | `src/engine/frameworks` | Criteria, weights, normalisers, grades and gates, as a versioned `FrameworkDefinition` | types only |
| Services | `src/server/services` | Load from the database, call engines, persist results in transactions, write the audit trail | engines, Drizzle |
| Reports | `src/server/reports` | Render PDFs from service data; log each report with its SHA-256 | services |
| API | `src/app/api/v1` | HTTP contract: validation, status codes, staff session and Origin check for writes | services |
| Database | `src/server/db` | Schema, migrations, driver selection, seed | — |

The UI (public pages and the staff admin) calls services directly from server components; external systems use the same services through the API. Both paths share one implementation.

## Key flows

### Evidence verification re-grades a device

```mermaid
sequenceDiagram
  participant U as Reviewer
  participant A as PATCH /api/v1/evidence/{id}
  participant E as evidence service
  participant V as evaluation service
  participant G as engines
  participant D as Postgres
  U->>A: { status: "verified", verifiedBy: "lab" }
  A->>A: staff session + Origin check + Zod validation
  A->>E: updateEvidence(id, patch)
  E->>D: update evidence, write activity
  E->>V: runEvaluation(slug)
  V->>D: transaction: lock the device row, then load spec, evidence, active framework
  V->>G: evaluateDevice(spec, evidence levels, framework)
  G-->>V: score, dimensions, trace, score band, awarded grade, gates
  V->>G: re-judge each active certificate under its own framework version
  V->>D: supersede previous evaluation, insert evaluation + dimension scores, supersede a certificate only if its grade under its own version changed
  V-->>A: { evaluation, previousGrade, gradeChanged, supersededCertificates }
  A-->>U: 200 { data }
```

### Certificate issue and verification

1. `issueCertificate` reads the current evaluation. It refuses Basic (409), generates `NS-YYYY-MMDD-XXXX` and builds the payload (device, framework version and checksum, input hash, score, grade and dates).
2. The fingerprint is `SHA-256(canonical JSON(payload))`. Any earlier active certificate for the device is superseded in the same transaction. Replacing one from an older framework version that is still valid needs confirmation (`409 confirm_replace`); an expired one is replaced without asking.
3. `verifyCertificateByCode` normalises the code, recomputes the fingerprint and reports `tampered` if it differs. Otherwise it reports `revoked`, `superseded`, `expired` or `valid`. Each lookup is logged.

## Staff admin and sign-in

The staff area lives at `/admin` in the same application. The public site is read-only; every write action sits in admin or behind the `/api/v1` write routes, which share the same checks.

Admin pages (`src/app/admin`): Overview, Devices (list, new, edit, archive, evidence), Criteria (active, retired, draft, preview, publish), Certificates (evidence queue, issue, revoke), Staff, Activity and Change password. Pages are `noindex`.

```mermaid
sequenceDiagram
  participant B as Browser
  participant P as proxy.ts
  participant L as POST /api/v1/staff/login
  participant S as staff auth service
  participant D as Postgres
  B->>P: GET /admin/devices (no ns_staff cookie)
  P-->>B: redirect to /admin/login?next=/admin/devices
  B->>L: username + password (Origin checked)
  L->>S: signIn
  S->>D: look up user, check lockout, verify scrypt hash (first run: bootstrap from ADMIN_* variables)
  S->>D: insert session (SHA-256 of a random 32-byte token)
  L-->>B: Set-Cookie ns_staff (HttpOnly, SameSite=Lax, Secure in production)
  B->>P: GET /admin/devices (cookie present)
  P-->>B: pass through, with the path for the sign-in return link
  Note over B,D: each page and write route then checks the session in the database
```

- **Passwords:** `node:crypto` scrypt with a per-user salt, stored as one encoded string and compared with `timingSafeEqual`. At least 12 characters. No auth library.
- **Sessions:** a database row per sign-in; the cookie holds only the random token, and the database stores its SHA-256. A session ends after 12 hours idle or 7 days absolute, on sign-out, when the account is disabled, and when its password changes or is reset.
- **Lockout:** five failed attempts lock a username for 15 minutes. Every failure shows the same message, so it does not reveal whether a username exists.
- **Two layers of checking:** `src/proxy.ts` only redirects visitors with no cookie, as a convenience. The real check is the database session lookup, made by every admin page and by `route(fn, { staff: true })` in `src/server/http.ts`, which also refuses a mismatched `Origin` (`cross_site_request`) and an account that must change its password (`password_change_required`).
- **First account:** while `staff_users` is empty, signing in with `ADMIN_USERNAME` and `ADMIN_INITIAL_PASSWORD` creates it with a forced password change.
- **Audit:** `activity_log` and `certificate_events` carry `actor_id`, shown in the admin Activity page.

### Criteria and certificates across versions

Criteria are edited as one draft at a time, previewed against every non-archived device (nothing written), then published in one transaction: the draft becomes active, the old version retired, and every non-archived device is re-evaluated. Publishing never supersedes certificates. A certificate stays valid until it expires and is judged under the framework version it was issued under, so a device's own data change supersedes it only if its grade under that version would change. Issuing under the new version over an older valid certificate asks for confirmation (`confirm_replace`). Every certificate is still a specimen.

## Database driver selection

| Condition | Driver | Behaviour |
|---|---|---|
| `DATABASE_URL` set | postgres-js → Supabase (pooler, `prepare: false`) | Migrations and seed are run explicitly (`npm run db:migrate`, `npm run db:seed`) |
| `PGLITE_DIR=memory`, or on Vercel without `DATABASE_URL` | PGlite in memory | Migrated and seeded on first use; resets on restart |
| otherwise | PGlite at `PGLITE_DIR` (default `./.data/pglite`) | Migrated and seeded on first use; persists |

Every mode uses the same SQL migrations and the same Drizzle schema. The test suite therefore runs against real Postgres semantics (constraints, enums, transactions) with no external dependencies.

## Design decisions

| Decision | Why | Trade-off |
|---|---|---|
| **Rules as data** (`FrameworkDefinition`, stored in `frameworks` with a checksum) | Real criteria arrive later; publishing NSF v1.1 must not touch code. Each evaluation records exactly which rules produced it. | Rule types are limited to the normaliser and gate kinds the engine implements (linear, log, inverse, boolean, present, enum map, step; dimension minimum, spec minimum, spec true, spec in set, evidence level). |
| **Score and grade are separate** | A score measures the device; a grade is earned. Gates such as verified evidence or NPU class can hold a high-scoring device below its score band, and the result says exactly why. | Two numbers to explain. The UI and reports always show both, side by side. |
| **Pure engines** | Deterministic, fast and exhaustively unit-tested without a database; reusable in UI, API and PDFs. | Services must assemble inputs (spec snapshot, evidence levels) explicitly. |
| **Snapshots, not references** | Evaluations store the input snapshot, input hash and framework checksum, so a result can be reproduced and audited later even if specs change. | Some data is duplicated in JSON columns. |
| **Integer rounding** | Totals are computed as integer tenths × weight percent, then rounded half-up, so displayed contributions always add up to the displayed total. | None in practice. |
| **Embedded Postgres fallback** | Zero-setup local runs and tests; a Vercel preview works before Supabase is connected. | In-memory mode on Vercel is ephemeral (writes reset on cold start). Production uses Supabase. |
| **Uniform API envelope** | `{ data }` on success, `{ error: { code, message, details? } }` on failure, so clients and the UI handle errors one way. | — |
| **Server-side PDFs with embedded fonts** | Reports render identically everywhere without a headless browser; fonts carry characters such as "≥". | Layout is written in React-PDF primitives, separate from web components. |

## Security and operation

- **Staff accounts.** Every data-changing endpoint needs a signed-in staff session (see Staff admin and sign-in below). Reads stay open. There is one staff role: any signed-in member can do everything, and each change is recorded against the person who made it. `POST /api/v1/demo/reset` restores the seed state, and works only when `ALLOW_DEMO_RESET=1`.
- All inputs are validated with Zod at the API boundary. Identifiers that must be UUIDs are checked before reaching the database, and malformed ones return 404 rather than a database error.
- Certificates and certificate PDFs carry a specimen notice, because criteria are sample criteria.
- Unexpected errors return a generic 500 message; details go to the server log only.

## Extending

- **New framework version:** in staff admin, open Criteria and start a draft (a copy of the active version with the next version label), edit it, preview the grade changes against every non-archived device, then publish by typing the version label. Publishing retires the old version and re-evaluates every non-archived device in one transaction; certificates stay valid under the version they were issued under. Old evaluations keep their own framework checksum. Don't insert framework rows by hand.
- **New criterion type:** add a `Normalizer` or `GateDef` variant in `types.ts` and handle it in `normalize.ts` or `grading.ts`, with tests.
- **New device:** add it to `data/devices-research.json` with sources, run `npx tsx scripts/import-devices.ts`, then reseed.
