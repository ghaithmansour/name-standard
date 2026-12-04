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
    API["/api/v1 route handlers<br/>Zod validation · error envelope · demo passcode"]
    SVC["Application services<br/>devices · evaluations · evidence · certificates<br/>analysis · dashboard"]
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
| API | `src/app/api/v1` | HTTP contract: validation, status codes, passcode for writes | services |
| Database | `src/server/db` | Schema, migrations, driver selection, seed | — |

The UI (pages, built in Plan 2) calls services directly from server components; external systems use the same services through the API. Both paths share one implementation.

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
  A->>A: passcode + Zod validation
  A->>E: updateEvidence(id, patch)
  E->>D: update evidence, write activity
  E->>V: runEvaluation(slug)
  V->>D: load spec, evidence, active framework
  V->>G: evaluateDevice(spec, evidence levels, framework)
  G-->>V: score, dimensions, trace, score band, awarded grade, gates
  V->>D: transaction: supersede previous evaluation, insert evaluation + dimension scores, supersede active certificate if the grade changed
  V-->>A: { evaluation, previousGrade, gradeChanged }
  A-->>U: 200 { data }
```

### Certificate issue and verification

1. `issueCertificate` reads the current evaluation. It refuses Basic (409), generates `NS-YYYY-MMDD-XXXX` and builds the payload (device, framework version and checksum, input hash, score, grade and dates).
2. The fingerprint is `SHA-256(canonical JSON(payload))`. Any earlier active certificate for the device is superseded in the same transaction.
3. `verifyCertificateByCode` normalises the code, recomputes the fingerprint and reports `tampered` if it differs. Otherwise it reports `revoked`, `superseded`, `expired` or `valid`. Each lookup is logged.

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

- **No user accounts in the MVP.** When `DEMO_PASSCODE` is set, write endpoints require the `x-demo-passcode` header (compared in constant time). Reads stay open for demonstrations. `POST /api/v1/demo/reset` restores the seed state.
- All inputs are validated with Zod at the API boundary. Identifiers that must be UUIDs are checked before reaching the database, and malformed ones return 404 rather than a database error.
- Certificates and certificate PDFs carry a specimen notice, because criteria are sample criteria.
- Unexpected errors return a generic 500 message; details go to the server log only.

## Extending

- **New framework version:** add `src/engine/frameworks/nsf-1.1.ts`, insert it into `frameworks` with status `active` (retire 1.0), and re-run evaluations. Old evaluations keep their own framework checksum.
- **New criterion type:** add a `Normalizer` or `GateDef` variant in `types.ts` and handle it in `normalize.ts` or `grading.ts`, with tests.
- **New device:** add it to `data/devices-research.json` with sources, run `npx tsx scripts/import-devices.ts`, then reseed.
