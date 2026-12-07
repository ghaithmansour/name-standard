# Testing

## How to run

```bash
npm test                 # all unit and integration tests
npm run test:coverage    # same, with a coverage report
npm run typecheck        # route type generation + TypeScript
npm run build            # production build (also validates route handler types)
npm run test:e2e         # browser end-to-end tests (Playwright, installed Chrome, in-memory database)
E2E_DEMO_PASSCODE=demo npx playwright test tests/e2e/passcode.spec.ts   # passcode behaviour
```

Integration tests use a fresh in-memory Postgres (PGlite) per suite. It is migrated with the real SQL migrations and seeded with the real device data, so no external services are needed. On Windows, `npm test` goes through `scripts/run-vitest.mjs`, which starts Vitest from the canonical-case path. Without it, a lower-case drive letter makes Vitest load itself twice.

## Strategy

| Layer | Approach | Why |
|---|---|---|
| Engines (`src/engine`) | Unit tests with hand-computed expectations and small fixture frameworks | The scoring, grading and cost formulas are the product; every rule is pinned by an exact number |
| Database | Migration and constraint tests on real Postgres semantics | Enums, unique keys and cascades behave as in production |
| Services | Integration tests through the real database | Re-grading, certificate supersession and tamper detection span several tables |
| API | Handlers called directly with `Request` objects | Status codes, error envelope, validation and passcode behaviour |
| Reports | Render all four PDFs; check the PDF header, size and audit log; route headers | Reports are a deliverable; rendering must not regress |
| Documentation | Generated framework tables compared against the framework data | The methodology document cannot drift from the code |

Development followed test-first practice: each behaviour's test was written and seen failing before the implementation.

## Suites

| Suite | What it proves |
|---|---|
| `unit/canonical` | Canonical JSON is key-order independent; SHA-256 matches the published test vector |
| `unit/normalize` | Every normaliser, clamping, and missing values returned as `null` rather than 0 |
| `unit/evaluate` | The reference total of 84.2 from 81.0/88.5/86.0/78.0/83.5 at 30/30/20/10/10; half-up rounding (70.25 → 70.3); not-applicable exclusion; missing data flagged; determinism and input-hash sensitivity |
| `unit/framework` | NSF v1.0 weights sum to 100; grade order and ranges; every criterion and gate reads a real field; all-maximum spec scores 100 (Platinum); scores stay within 0–100 |
| `unit/grading` | 84.2 in the Gold range is awarded Silver while the benchmark is pending; verifying it gives Gold; a 38-TOPS NPU is capped below Gold; null values fail gates without throwing; points needed (77.4 → 2.6) |
| `unit/certificate` | Code format and determinism; month arithmetic (31 Jan + 1 month = 28 Feb); all six verification states; code normalisation |
| `unit/compare` | 2–4 device limits, duplicates, unknown baseline; ties; deltas against any baseline; nulls never best |
| `unit/decision` | Weights sum to 100 for every organisation × workload; exclusion reasons (price, grade, OS, memory, NPU, weight, form factor); cheaper wins ties; 80/20 blend; singular/plural wording |
| `unit/procurement` | A hand-computed TCO line (acquisition 200,000 + warranty 16,000 + management 48,000 + energy 1,224 = 265,224; 663 per device-year; 69 affordable units); a budget below one unit; validation of quantity and horizon; assumption overrides; best value limited to certifiable devices |
| `unit/docs` | `docs/METHODOLOGY.md` framework tables equal the generated output |
| `integration/db` | Migrations create every table; slugs are unique; migrating twice is a no-op |
| `integration/seed` | 10–20 devices, each with sources, three evidence items and one completed evaluation; ≥ 4 distinct grades; at least one device held below its band; one active framework with a matching checksum; demo reset restores state |
| `integration/services` | One completed evaluation, one active certificate and one active framework enforced by the database; a certificate column edited outside the platform is reported as tampered; filters; device detail (EliteBook X G1a: 84.2, Gold band, Silver awarded); evidence verification re-grades Silver → Gold; certificate valid, case-insensitive, expired, superseded after evidence rejection, tampered after a payload edit, superseded on re-issue, revoked; Basic not certifiable; dashboard totals |
| `integration/analysis` | Candidates and OS family; 4-device comparison; unknown device; government Gold-minimum profile; procurement persisted |
| `integration/api` | Every endpoint's success path; 400 for invalid category, comparisons, quantity 0, malformed JSON; 404 for unknown resources; 401 without passcode; 409 for Basic; re-grading through PATCH; demo reset |
| `integration/reports` | All four PDFs render (valid header, > 2 KB), embed the logo artwork and are logged; unknown subjects 404; route returns `application/pdf` as an attachment |
| `unit/db-client` | The Postgres client never pipelines (`max_pipeline: 1`) or prepares statements, and closes idle sockets: Supabase's transaction pooler stalls on pipelined queries |
| `unit/public-base-url` | Certificate QR links: `PUBLIC_BASE_URL` (a bare host gets https), else the Vercel production domain, else localhost |

## Latest results

Run on 4 Dec 2026 (Node 26, Windows 11):

```
Test Files  23 passed (23)
     Tests  155 passed (155)
```

Coverage (`npm run test:coverage`):

| Area | Statements | Branches | Functions | Lines |
|---|---:|---:|---:|---:|
| All files | 95.4% | 84.0% | 94.3% | 96.7% |
| `src/engine` | 99.2% | 87.9% | 100% | 100% |
| `src/server/services` | 93.2% | 82.3% | 95.7% | 98.6% |
| `src/server/reports` | 97.5% | 81.0% | 95.5% | 97.3% |
| `src/server/db` | 74.7% | 50.0% | 57.7% | 75.4% |

The lower database figure comes from the Supabase (postgres-js) connection branch, which tests don't exercise because they use PGlite, and from schema declarations Drizzle never calls. The Postgres path is verified at deployment (see `DEPLOYMENT.md`).

## Other checks performed

- `npm run build`: clean production build with no warnings. Pages use partial prerendering: a static shell is served instantly and data streams in. Every `/api/v1` route is server-rendered on demand, and no database access happens at build time.
- Production server smoke test (`next start` with the embedded database): `/api/v1/health`, `/api/v1/devices?grade=platinum` and a 400 validation error, all as expected.
- Visual review of the four generated PDFs: layout, embedded fonts, grade marks, QR code and specimen notice.

## End-to-end tests (Playwright)

The tests drive the installed Chrome against `next dev` on an in-memory database. Each spec restores the seed data first.

| Spec | What it proves |
|---|---|
| `shell`, `overview` | Wordmark, eight module drawers, comparison tray; catalogue readings, assay tray, held-back device, framework plaque |
| `devices` | Grade and text filters; adding devices fills the comparison tray |
| `device-evaluation` | 84.2 in the Gold range awarded Silver; verifying the benchmark gives Gold; issuing a certificate; a Basic device cannot be certified; criteria trace; not-found |
| `evaluate` | Framework weights and gates rendered from data; running an evaluation |
| `compare` | Four columns with best values; empty state; baseline; comparison PDF |
| `decide` | Government profile with form-factor and grade requirements; exclusions with reasons; compare top 3; hand-off to procurement |
| `certify` | Public verification (valid, case-insensitive, not found); revocation from the registry; evidence queue action |
| `procure` | Budget fit and best value; procurement PDF; inline validation |
| `reports` | All four PDF generators; report log |
| `demo-flow` | The whole investor demo in one pass: overview → held back → verified → Gold → certificate → public verification → comparison → recommendation → procurement → PDF |
| `passcode` | With `DEMO_PASSCODE` set: writes prompt for it, a wrong passcode is rejected, the right one succeeds; reading needs none |

Latest run (4 Dec 2026): **33 passed** (default run, 1.9 min) and **2 passed** (passcode run).

The browser suite runs against `next dev` with in-memory PGlite. Production rendering against Supabase was checked separately with `next build && next start` on the real database: every page completed with its data in 0.4–2.4 s over three rounds. Before the `max_pipeline` fix, Overview and Devices never finished.

## Not yet covered

- Load testing. Not in MVP scope, as the catalogue is small and every query is indexed.
