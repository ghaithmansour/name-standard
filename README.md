# Name Standard — AI Device Intelligence Platform

Name Standard evaluates AI PCs and AI devices against a published, versioned standard. It grades and certifies them, compares them, recommends devices to government and enterprise buyers, and produces procurement-grade PDF reports.

This repository holds the MVP: the evaluation, grading, certification, comparison, recommendation, procurement and reporting engines, their REST API, and all eight platform screens plus public certificate verification. The screens use the chosen visual direction, "Hallmark" (see `design/concepts/01-hallmark.html`).

> **Sample criteria.** The evaluation framework (NSF v1.0), the decision rules and the cost assumptions are placeholders that demonstrate the mechanism. Certificates are marked as specimens. Real criteria are introduced by publishing a new framework version; no engine or UI code changes. Device specifications come from public manufacturer sources, and prices are indicative.

## What it does

| Module | What works today |
|---|---|
| Device intelligence | 17 real 2024–2025 business AI devices with typed specs, sources and confidence notes |
| Evaluation engine | Deterministic scoring from framework data, with a full per-criterion trace, input hash and framework checksum |
| Grading | Score and grade kept apart: a grade needs its score range **and** all of its requirements (gates) |
| Certification | Evidence management, automatic re-grading, certificates with SHA-256 fingerprints, public verification (valid, expired, revoked, superseded, tampered) |
| Comparison | 2–4 devices, aligned rows, best value per row, differences from a baseline |
| Decision engine | Rule-based recommendations for government, enterprise, education and healthcare profiles, with reasons and trade-offs (sample rules) |
| Procurement | Requirements, eligibility, budget fit and multi-year total cost of ownership, with labelled assumptions |
| Reports | Evaluation, comparison, procurement and certificate PDFs |
| API | Versioned REST API at `/api/v1` with validation and a uniform error envelope |

## Quick start

Requires Node.js 22 or later. No database setup is needed: an embedded Postgres (PGlite) is created, migrated and seeded on first use.

```bash
npm install
npm run dev            # http://localhost:3000, API at /api/v1
npm test               # unit + integration tests (in-memory Postgres)
npm run test:e2e       # browser end-to-end tests (uses your installed Chrome)
npm run build          # production build
```

To use Supabase (or any Postgres), set `DATABASE_URL` in `.env.local` and run `npm run db:migrate && npm run db:seed`. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## The demo story

The **HP EliteBook X G1a** scores **84.2**, which is in the Gold range, but it is awarded **Silver**: its independent NPU benchmark is still pending, and Gold requires verified evidence. Verifying that one item re-grades the device to Gold, and supersedes any Silver certificate already issued. The certificate's public verification page then reports the change.

## Documentation

| Document | Contents |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | System architecture, request flows, design decisions |
| [docs/DATABASE.md](docs/DATABASE.md) | Schema, ER diagram, constraints, migrations, seed data |
| [docs/API.md](docs/API.md) | Every endpoint, with request schemas, real response examples and error codes |
| [docs/METHODOLOGY.md](docs/METHODOLOGY.md) | Evaluation method, scoring formulas, grade gates, decision and cost-of-ownership models |
| [docs/TESTING.md](docs/TESTING.md) | Test strategy, suites and latest results |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Local, Supabase and Vercel deployment, and demo operation |

## Repository layout

```
src/engine/           pure domain engines (no I/O): evaluation, grading, certificates, compare, decision, procurement
src/engine/frameworks NSF v1.0 sample framework (data) + Markdown renderer for the methodology doc
src/server/db/        Drizzle schema, PGlite/Postgres client, migrations runner, seed data
src/server/services/  application services (persist through Drizzle, call the engines)
src/server/reports/   PDF documents (@react-pdf/renderer)
src/app/api/v1/       REST route handlers
data/                 sourced device research (input to scripts/import-devices.ts)
drizzle/              generated SQL migrations
tests/                unit (engines) and integration (database, services, API, PDFs)
design/concepts/      the five visual directions considered; Hallmark was chosen
```

## Tech stack

Next.js 16 (App Router) and TypeScript, Tailwind CSS 4, Drizzle ORM, Postgres (Supabase in production, PGlite locally and in tests), Zod, @react-pdf/renderer and Vitest.
