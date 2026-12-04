# Name Standard UI (Hallmark) Implementation Plan (Plan 2 of 2)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the eight platform modules and the public certificate verification page in the client-approved "Hallmark" visual direction, on top of the finished core platform, with Playwright end-to-end tests, then deploy to Vercel + Supabase.

**Architecture:** Next.js App Router server components read through the existing services (`src/server/services/*`) after `await connection()`, inside Suspense boundaries (Cache Components is on). Mutations go from small client components to the existing `/api/v1` endpoints via one `apiFetch` helper that adds the demo passcode and refreshes the route. Visual primitives live in `src/components/hallmark/*`; module screens in `src/app/(platform)/*`.

**Tech Stack:** Next.js 16, React 19, Tailwind CSS 4 (tokens in `globals.css` `@theme`), `next/font/google`, Playwright (system Chrome channel).

**Spec:** `docs/superpowers/specs/2026-12-04-name-standard-platform-design.md` (§14 UI); approved mockup `design/concepts/01-hallmark.html`; core plan `docs/superpowers/plans/2026-12-04-core-platform.md`.

## Global Constraints

- Visual language = `design/concepts/01-hallmark.html`: velvet ground `#123A33` (deep `#0B2924`, lift `#18463E`), ivory ink `#ECE8DE` / `#B3C5BD` / `#9DB5AB`, pewter rules `rgba(206,216,211,.20)`, copper `#D69062` only for "not met / pending / held back"; metal finishes only where a grade is shown (platinum, gold, silver, steel = Standard, iron = Basic).
- Typefaces: Gilda Display (engraved headings, numerals), Public Sans (text), Montserrat 800/300 (wordmark only), Marcellus SC (punch letters only).
- Grade cartouche shapes: Platinum hexagon, Gold shield, Silver clipped rectangle, Standard oval, Basic square; symbols Pt / Au / Ag / St / Fe. Same shapes as `src/server/reports/components.tsx`.
- Score and grade are always shown side by side and visually distinct; any held-back grade shows the failing gates and the next-grade path.
- Every rule, threshold and label comes from engine data/labels (`src/engine/labels.ts`, framework definition) — no thresholds in components.
- Sample criteria are labelled wherever grades, recommendations or certificates appear ("sample criteria"); certificates show the specimen notice.
- Copy: plain, sentence case, user's terms; buttons say exactly what happens; errors say what happened and how to fix it.
- Quality floor: keyboard focus visible (`#F1F3F5` outline), WCAG AA contrast on velvet, `prefers-reduced-motion` respected, responsive to 390 px.
- One signature motion only: the hallmark strike on certificate issue. No scattered entrance animations.
- No mention of Claude in code, comments, commits or UI.

## Review Focus

1. A device with no certificate, a revoked/superseded certificate, or Basic grade → certificate panel shows the right state and the issue button is disabled with the reason for Basic. (Task 4)
2. Write action when `DEMO_PASSCODE` is set and the visitor has not entered it → passcode prompt appears, the action retries after entry, and a wrong passcode shows a clear message. (Task 1, E2E Task 11)
3. Compare tray with 0 or 1 device → compare page explains how to add devices instead of erroring; a 5th add is refused with a message. (Tasks 1, 6)
4. Procurement form with empty/invalid numbers → inline validation messages from the API `details`, no crash. (Task 9)
5. `/verify/<code>` for unknown/lower-case/expired codes → correct state page, never a 500. (Task 8)

---

### Task 1: Design system, app shell, client helpers

**Files:** Create `src/app/layout.tsx` (replace), `src/app/globals.css` (replace), `src/components/hallmark/{Wordmark,GradeMark,MetalDefs,Well,Button,ScoreScale,PassMark,EmptyState}.tsx`, `src/components/shell/{CabinetNav,CompareTray,PasscodeDialog,AppShell}.tsx`, `src/lib/client/{api.ts,compare-tray.ts}`, `src/app/(platform)/layout.tsx`; Test `tests/unit/compare-tray.test.ts`.

**Interfaces — Produces:**
- `GradeMark({ grade, size?: "sm"|"md"|"lg"|"xl", state?: "struck"|"ghost" })` — SVG cartouche filled with the metal gradient (defs from `MetalDefs`, rendered once in the shell).
- `ScoreScale({ score, band, awarded })` — five-segment metal groove with needle at `score`, labels from `GRADE_LABEL`, awarded segment marked.
- `Well` (inset panel), `Button` (`variant: "plate" | "line"`), `PassMark({ passed })`, `EmptyState({ title, body, action? })`.
- `compareTray` reducer (pure, tested): `trayReducer(state: string[], action: { type: "add"|"remove"|"clear"; slug?: string }): { state: string[]; error?: string }` — max 4, no duplicates (`"The comparison holds 4 devices. Remove one first."`).
- `useCompareTray()` (localStorage-backed hook), `CompareTray` header indicator (4 cells) linking to `/compare?d=a,b,…`.
- `apiFetch<T>(path, init): Promise<T>` — sends `x-demo-passcode` from sessionStorage; on 401 `passcode_required` opens `PasscodeDialog`, retries once; throws `ApiClientError { code, message, details }` otherwise.
- `CabinetNav` — the 8 modules as cabinet drawers (Overview `/`, Devices `/devices`, Evaluate `/evaluate`, Compare `/compare`, Decide `/decide`, Certify `/certify`, Procure `/procure`, Reports `/reports`), active drawer pulled out (`aria-current="page"`); horizontal scroll under 760 px.

- [ ] Step 1: failing tests for `trayReducer` (add, duplicate refused, 5th refused with message, remove, clear).
- [ ] Step 2: implement reducer → PASS.
- [ ] Step 3: fonts via `next/font/google` (`Gilda_Display`, `Public_Sans`, `Montserrat` 300/800, `Marcellus_SC`) as CSS variables; tokens + velvet background (noise SVG + radial lights from the mockup) + focus ring in `globals.css`.
- [ ] Step 4: primitives + shell; `(platform)/layout.tsx` renders header (Wordmark, CabinetNav, CompareTray), `<main>`, footer note "Sample criteria for demonstration · specifications from public sources · prices indicative".
- [ ] Step 5: screenshot `/` with headless Chrome at 1440×900 and 390 px (iframe harness as in `design/concepts/shots/03-mobile-harness.html`); compare with the mockup; fix. `npm run build` clean.
- [ ] Step 6: commit `feat(ui): Hallmark design system and app shell`.

### Task 2: Overview (dashboard)

Route `src/app/(platform)/page.tsx`. Data `getDashboard`, `listDevices`. Content: framework plaque (code, version, checksum, "sample criteria"); four readings (devices, evaluated, active certificates, held below score band); grade distribution as five metal ingots sized by count, each linking to `/devices?grade=…`; the held-back devices list ("in the Gold range, awarded Silver — benchmark pending") linking to their evaluation; recent activity ledger (from `recentActivity`); the demo path card (evaluate → verify → certify → compare → decide → procure).
- [ ] E2E first (Task 11 harness): `/` shows "17 devices", a Platinum ingot with count 1, and the HP EliteBook X G1a in the held-back list → implement → screenshot review → commit `feat(ui): overview dashboard`.

### Task 3: Devices catalogue

Route `/devices` with search params `category`, `grade`, `q` (server-side via `listDevices`). "Specimen tray" grid: each device is a tag card with GradeMark, name, processor, NPU TOPS, memory, indicative price, score; held-back devices show a copper "in Gold range" note. Filter bar (form GET, works without JS). "Add to comparison" per card (client).
- [ ] E2E first: filter `grade=platinum` shows exactly the HP ZBook Ultra; search "thinkpad" shows 3; add 2 devices → tray shows 2 of 4 → implement → commit `feat(ui): device catalogue`.

### Task 4: Device evaluation (the Hallmark screen)

Route `/devices/[slug]` (`notFound()` for unknown). Three columns as in the mockup: Specimen (ticket of key specs, evidence list with status + actions, framework line, add to comparison); Assay reading (score numerals, `ScoreScale`, dimension ledger with bars and contributions, total; expandable criteria trace per dimension showing raw value, score, weight, missing/not applicable); Hallmark (strip with maker mark from vendor, NS standard mark, grade slot, date letter for issue year; awarded grade + reason; held-back box with ghost mark, gate checklist, "To reach Gold, verify …"; certificate panel: code, validity, fingerprint, status; actions Issue certificate / Download evaluation PDF / Re-run evaluation).
Client islands: `EvidenceActions` (Verify by manufacturer / Verify by lab / Mark pending / Reject → `PATCH /api/v1/evidence/{id}` → `router.refresh()`, toast with grade change "Silver → Gold"); `HallmarkStrip` (Issue certificate → `POST /api/v1/certificates` → strike animation (punch drop 140 ms, recoil 220 ms, flash) → refresh; reduced motion: no animation); disabled with reason for Basic.
- [ ] E2E first: open HP EliteBook X G1a → shows 84.2, "Gold range", awarded Silver, failing gate "Evidence verified by manufacturer or lab"; click "Verify by lab" on the NPU benchmark → awarded Gold; click "Issue certificate" → certificate code `NS-…` shown → its verify link reports valid; Mac mini shows issue disabled "Basic is an assessment only" → implement → commit `feat(ui): device evaluation with evidence actions and certificate strike`.

### Task 5: Evaluate (engine and framework)

Route `/evaluate`. Framework explorer from `getActiveFramework().definition`: dimensions with weights (as a five-part metal bar), each dimension's criteria with plain-language mapping (reuse `renderFrameworkMarkdown` logic via a shared `describeNormalizer`), grade table with gates; pipeline explanation (specs → criteria → dimensions → total → score band → gates → awarded grade → certificate). "Run evaluation" picker (device select → `POST /api/v1/evaluations` → link to result). Recent evaluations list.
- [ ] E2E first: page lists the five dimensions with 30/30/20/10/10 and the Gold gates; running an evaluation for Dell Latitude 7455 navigates to its result → implement → commit `feat(ui): evaluation engine and framework explorer`.

### Task 6: Compare

Route `/compare?d=a,b,c,d&base=slug`. Up to four columns (from tray or picker); header with GradeMarks; rows grouped by dimension from `compareBySlugs`; best values marked with a small silver pip; deltas vs baseline; "Show differences only" toggle (client, hides `allEqual` rows); baseline selector; Download comparison PDF. Empty/1-device state explains how to add devices.
- [ ] E2E first: `/compare?d=hp-elitebook-x-g1a-14,lenovo-thinkpad-p14s-gen6-amd,apple-macbook-pro-14-m4-pro,dell-latitude-7455` shows 4 columns, "Total score" row best = P14s; `/compare` empty state text; PDF link returns `application/pdf` → implement → commit `feat(ui): comparison`.

### Task 7: Decide

Route `/decide`. Form (client): organisation type, fleet size, workloads (multi), OS, form factors, Copilot+, minimum memory, maximum weight, minimum NPU, unit budget, minimum grade → `POST /api/v1/recommendations`. Results: weight profile bar, ranked shortlist (rank, GradeMark, fit, value, final, reasons, trade-offs), excluded list with reasons, rules applied; "sample rules" label; "Compare top 3" adds to tray; "Start procurement" pre-fills `/procure`.
- [ ] E2E first: Government + secure operations + laptops only + min Silver → first result shown with reasons; excluded includes "AI workstation is not an allowed form factor" → implement → commit `feat(ui): decision engine`.

### Task 8: Certify and public verification

Route `/certify`: evidence queue (all pending/submitted items across devices with actions), certificate registry (code, device, grade mark, score, issued, expires, status; revoke action), verify-by-code box. Routes `/verify` (code entry) and `/verify/[code]` (public, outside the platform shell but same visual language): state seal (valid / expired / revoked / superseded / tampered / not found), certificate facts, fingerprint recomputation note, history timeline, specimen notice, link to certificate PDF.
- [ ] E2E first: issue via API then `/verify/<lower-case code>` shows "Valid"; `/verify/NS-0000-0000-ZZZZ` shows "No certificate with this code"; revoke from registry → verify shows "Revoked" → implement → commit `feat(ui): certification registry and public verification`.

### Task 9: Procure

Route `/procure`. Form: title, organisation, type, quantity, budget, horizon, minimum grade, form factors, OS, memory, extended warranty, assumption overrides (energy price, usage hours, warranty %) → `POST /api/v1/procurement/analyze` → results: best-value plaque, budget gauge (acquisition vs budget per line), ranked cost table, excluded list, assumptions panel; Download procurement PDF; recent analyses list. Validation errors from `details` shown inline per field.
- [ ] E2E first: 250 laptops, US$500,000, 4 years, min Silver → best value shown and PDF downloads; quantity 0 → inline "Quantity must be at least 1." → implement → commit `feat(ui): procurement analysis`.

### Task 10: Reports

Route `/reports`. Four report generators (evaluation: device select; comparison: up to 4 devices / from tray; procurement: recent analysis select; certificate: active certificate select) each a direct download link to `/api/v1/reports/...`; report log (kind, subject, time, SHA-256 prefix).
- [ ] E2E first: each link responds `application/pdf`; generating one adds a row to the log → implement → commit `feat(ui): report center`.

### Task 11: End-to-end test harness and demo-flow test

**Files:** `playwright.config.ts` (system Chrome `channel: "chrome"`, `webServer: next dev -p 3200` with `PGLITE_DIR=memory`, `PUBLIC_BASE_URL=http://localhost:3200`), `tests/e2e/*.spec.ts`, script `test:e2e`. Written at Task 1 and grown per task (each task's E2E is written before its UI). Final spec `tests/e2e/demo-flow.spec.ts` runs the investor demo end to end (reset → overview → device → verify evidence → issue → verify publicly → compare → decide → procure → PDF) and a passcode spec (`DEMO_PASSCODE=demo`: write prompts, wrong passcode message, retry succeeds).
- [ ] Commit `test(e2e): demo flow and passcode` and record results in `docs/TESTING.md`.

### Task 12: Deploy

Requires the client: GitHub repo `ghaithmansour/name-standard` (private, empty) and `.env.local` with the Supabase pooler `DATABASE_URL`.
- [ ] `npm run db:migrate && npm run db:seed` against Supabase; `npm run dev` → `/api/v1/health` reports `postgres`.
- [ ] Merge `core-platform` and UI work to `main`; `git remote add origin …`; push (with the client's go-ahead).
- [ ] Client imports the repo in Vercel; set `DATABASE_URL`, `PUBLIC_BASE_URL`, `DEMO_PASSCODE`; deploy; verify health, a certificate QR from a phone, and the demo flow on the live URL. Update `docs/DEPLOYMENT.md` with the live URL.
