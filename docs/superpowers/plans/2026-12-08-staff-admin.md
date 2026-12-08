# Staff Admin Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A staff-only `/admin` area: username and password sign-in, device catalogue management, and scoring-criteria versions (draft, preview, publish). Every data-changing action moves there, and the public site becomes read-only.

**Architecture:**
- **Data layer:** new tables `staff_users` and `staff_sessions`, plus a few columns. Pure engine modules validate frameworks and describe spec fields. Server services hold all the rules.
- **Writes:** writes stay JSON API routes under `/api/v1`. The shared `route()` wrapper now requires a staff session cookie instead of the demo passcode.
- **Admin pages:** server components that call `requireStaffPage()`, with small client components that call `apiFetch`. One `proxy.ts` gives an optimistic redirect to the login page.

**Tech Stack:** Next.js 16.5 App Router (cacheComponents), Drizzle ORM, PGlite in tests and locally, Supabase Postgres in production, zod 4, Vitest 5, Playwright, and Node `crypto` (scrypt, randomBytes, timingSafeEqual).

**Spec:** `docs/superpowers/specs/2026-12-08-admin-design.md` (approved 2026-12-08).

## Global Constraints

- **Next.js docs:**
  - Read the bundled Next docs before writing Next-specific code: `node_modules/next/dist/docs/app/guides/authentication.md`, `.../file-conventions/proxy.md`, `.../functions/cookies.md`, `.../functions/redirect.md`.
  - The file is `src/proxy.ts`, never `middleware.ts`.
- **cacheComponents is on.** Any page code that reads `cookies()` or the database must sit inside a `<Suspense>` boundary, as every existing page does (an outer page component plus an inner async `…Content` component).
- **No new runtime dependencies.** Hashing uses `node:crypto` scrypt; tokens use `randomBytes(32)`; comparisons use `timingSafeEqual`.
- **Fixed values:**

  | Setting | Value |
  |---|---|
  | Password minimum | 12 characters |
  | Lockout | 5 failed attempts → locked for 15 minutes |
  | Sessions | end after 12 hours idle or 7 days absolute |
  | Cookie | `ns_staff`: `HttpOnly`, `Path=/`, `SameSite=Lax`, `Max-Age=604800`, plus `Secure` when `NODE_ENV === "production"` |

- **Sign-in error copy:** one string for an unknown username, a wrong password, a disabled account and a locked account: `Username or password is not right, or the account is locked. Try again in 15 minutes or ask a colleague.`
- **Bootstrap:**
  - Uses `ADMIN_USERNAME` and `ADMIN_INITIAL_PASSWORD`, only while `staff_users` is empty.
  - The account created this way has `must_change_password = true`.
  - Without the variables, the login page shows: `No staff account exists yet. Set ADMIN_USERNAME and ADMIN_INITIAL_PASSWORD on the server, then sign in with them.`
- **Demo reset:** only when `ALLOW_DEMO_RESET === "1"`. It never touches `staff_users` or `staff_sessions`.
- **API error codes** (envelope `{ error: { code, message, details? } }`, as today):

  | Status and code | When |
  |---|---|
  | 401 `staff_session_required` | no or invalid session; message `Sign in to staff admin to do this.` |
  | 403 `password_change_required` | the account must change its password first |
  | 403 `cross_site_request` | `Origin` is present and differs from the request host |
  | 401 `sign_in_failed` | failed sign-in; message is the error copy above |
  | 403 `demo_reset_disabled` | demo reset called without `ALLOW_DEMO_RESET` |
  | 409 `confirm_replace` | issuing would replace an older-version certificate; details `{ code, grade, framework, expiresAt }` |

- **Rules from the spec:**
  - Every certificate stays a specimen: `specimen: true`, the `SPECIMEN_NOTICE` and the PDF mark are unchanged.
  - Framework `sample` is forced to `true` on every draft save.
  - Devices are archived, never deleted. There is no hard delete anywhere.
  - A slug is set at creation and is never editable afterwards.
  - Publishing never supersedes a certificate.
- **Testing:**
  - TDD throughout.
  - Run single files with `npm test -- <path>` (never `npx vitest`, which fails on Windows path casing).
  - E2E: `npx playwright test <path>`.
- **Local servers:** start them from Bash with `DATABASE_URL=` and check that `/api/v1/health` reports `dbMode: pglite-memory`. Never connect to the live database.
- **Repository rules:**
  - Commits carry no assistant attribution: no Co-Authored-By line and no mention of an AI tool.
  - `.claude/` is never committed.
  - Never print or commit `DATABASE_URL`.
- **Copy:** plain sentence case, the site's existing voice. Errors say what happened and what to do.

## Review Focus

1. **Session fixation and leftover sessions.** After a password change, reset or disable, the user's other existing cookies must stop working at once (Tasks 3 and 4 pin this).
2. **Publish atomicity.** If re-evaluating any device fails during publish, the draft must still be a draft and the old version still active (Task 7 pins this with an injected failure).
3. **An archived device reached by old links.** `/devices/<slug>`, the verify page, and its certificate PDF and evaluation PDF must keep working. Compare, decide and procure must refuse it as an unknown device, not crash (Task 8 pins this).
4. **A draft saved with an invalid definition** (weights ≠ 100, min ≥ max, a field the engine doesn't know). It must save and show its issues, but preview and publish must refuse with the list of issues, not throw a 500 (Task 7 pins this).
5. **Concurrent first sign-in during bootstrap.** Two simultaneous first logins must not create two accounts or fail with a 500. The unique username index plus a create-on-conflict re-read covers it (Task 3 pins this).

---

## File Structure

```
drizzle/0002_staff_admin.sql                 generated migration (+ meta snapshot/journal)
src/server/db/schema.ts                      + staffUsers, staffSessions; devices.archivedAt; frameworks.publishedAt nullable,
                                               frameworks_one_draft; activityLog.actorId; certificateEvents.actorId
src/server/db/seed/index.ts                  reset keeps staff tables; seed sets publishedAt
src/server/auth/policy.ts                    constants + copy (pure)
src/server/auth/password.ts                  hashPassword / verifyPassword (node:crypto)
src/server/auth/staff.ts                     accounts, sign-in, lockout, bootstrap, sessions (DB service)
src/server/auth/cookies.ts                   Set-Cookie strings, cookie parsing, Origin check (pure)
src/server/auth/page.ts                      requireStaffPage() for server components ("server-only")
src/proxy.ts                                 optimistic /admin redirect
src/server/http.ts                           route(fn, { staff: true }) replaces { write: true }; passcode removed
src/engine/spec-fields.ts                    SPEC_FIELDS catalogue (pure)
src/engine/frameworks/validate.ts            validateFramework, nextVersion (pure)
src/server/services/criteria.ts              drafts, preview, publish
src/server/services/catalogue.ts             create / update / archive devices, add evidence, admin list
src/server/services/evaluations.ts           cross-version supersede rule, actor
src/server/services/certificates.ts          active-version check, confirm_replace, actor
src/server/services/evidence.ts              actor
src/server/services/devices.ts               archived exclusion, archivedAt on detail, framework on CertificateView
src/server/services/analysis.ts              archived exclusion
src/server/services/dashboard.ts             public feed hides kind "staff"
src/server/validation.ts                     + auth, staff, device, evidence, framework schemas
src/app/api/v1/staff/{login,logout,password}/route.ts
src/app/api/v1/staff/users/route.ts, users/[id]/{reset-password,disable}/route.ts
src/app/api/v1/devices/route.ts (+POST), devices/[slug]/route.ts (+PATCH), devices/[slug]/archive/route.ts,
  devices/[slug]/evidence/route.ts (+POST)
src/app/api/v1/frameworks/draft/route.ts (POST/PUT/DELETE), frameworks/draft/publish/route.ts
src/app/admin/layout.tsx                     noindex metadata
src/app/admin/login/page.tsx
src/app/admin/(staff)/layout.tsx             shell: wordmark + "Staff", nav, name, Sign out
src/app/admin/(staff)/{page,activity,staff,password,certificates}/…
src/app/admin/(staff)/devices/{page,new/page,[slug]/page,[slug]/edit/page}.tsx
src/app/admin/(staff)/criteria/{page,draft/page,draft/preview/page,[version]/page}.tsx
src/components/admin/…                       client components (forms, dialogs, editors)
src/lib/client/api.ts                        passcode removed; 401 → login redirect
public site: layout, overview, device page, evaluate, certify — write controls removed
tests/fixtures/staff.ts, tests/fixtures/frameworks.ts
tests/e2e/global-setup.ts, helpers.ts, admin-*.spec.ts, public-read-only.spec.ts
docs: API, ARCHITECTURE, DATABASE, DEPLOYMENT, TESTING; .env.example
```

---

### Task 1: Schema and migration

**Files:**
- Modify: `src/server/db/schema.ts`, `src/server/db/seed/index.ts`
- Create: `drizzle/0002_staff_admin.sql` (via `npm run db:generate -- --name staff_admin`, then append the partial index by hand if drizzle-kit does not emit it)
- Test: `tests/integration/db.test.ts`

**Interfaces:**
- Produces:
  - `staffUsers`: id uuid; username text unique (lower-case); displayName; passwordHash; mustChangePassword bool default false; disabledAt ts null; failedLogins int default 0; lockedUntil ts null; lastLoginAt ts null; createdAt; createdBy uuid null → staffUsers.id.
  - `staffSessions`: id; tokenHash text unique; userId → staffUsers.id on delete cascade; createdAt; expiresAt; lastSeenAt.
  - `devices.archivedAt` (ts null).
  - `frameworks.publishedAt` becomes nullable with no default, plus partial unique index `frameworks_one_draft` on (status) where status = 'draft'.
  - `activityLog.actorId` and `certificateEvents.actorId`: uuid null → staffUsers.id on delete set null.
  - `resetDemoData` truncates everything except `staff_users` and `staff_sessions`.

- [ ] **Step 1: Write failing tests** in `tests/integration/db.test.ts`:
  - `"only one framework draft can exist"`: insert two `status: "draft"` rows (versions 9.1 and 9.2) → the second rejects.
  - `"staff usernames are unique"`.
  - `"demo reset keeps staff accounts and sessions"`: insert a user and a session, call `resetDemoData`, and both counts are still 1; the device count is the seed count.
  - `"seeded framework has a publishedAt"`.
- [ ] **Step 2: Run** `npm test -- tests/integration/db.test.ts`. Expected: FAIL (`staffUsers` is not exported).
- [ ] **Step 3: Implement** the schema changes and generate the migration.
  - The seed sets `publishedAt: new Date()` on the framework insert.
  - Do not add `staff_users` or `staff_sessions` to `ALL_TABLES`.
  - `TRUNCATE … CASCADE` cannot reach them: they reference no truncated table, and the `actor_id` columns point from truncated tables to staff, not the other way. The new test proves it.
- [ ] **Step 4: Run** `npm test`. Expected: the whole suite PASSES (155 + 4).
- [ ] **Step 5: Commit** `feat(db): staff accounts, sessions, archived devices, one framework draft, actors`.

### Task 2: Password hashing and auth policy

**Files:**
- Create: `src/server/auth/policy.ts`, `src/server/auth/password.ts`
- Test: `tests/unit/password.test.ts`

**Interfaces:**
- Produces:
  - `policy.ts`: `PASSWORD_MIN = 12`, `LOCKOUT_ATTEMPTS = 5`, `LOCKOUT_MS = 15 * 60_000`, `SESSION_IDLE_MS = 12 * 3_600_000`, `SESSION_MAX_MS = 7 * 86_400_000`, `COOKIE_NAME = "ns_staff"`, `SIGN_IN_ERROR` (exact copy above), `NO_ACCOUNT_NOTICE`.
  - `password.ts`: `hashPassword(pw: string): Promise<string>` and `verifyPassword(pw: string, stored: string): Promise<boolean>`.
    - Format: `scrypt$16384$8$1$<salt base64url 16 bytes>$<key base64url 64 bytes>`.
    - `verifyPassword` reads the parameters from the stored string, returns false for a malformed string, and compares with `timingSafeEqual`.
  - `checkNewPassword(pw: string): string | null`: returns the error message `Use at least 12 characters.` or null.

- [ ] **Step 1: Write failing tests:**
  - A hash verifies its own password.
  - The wrong password fails.
  - Two hashes of the same password differ (salt).
  - A hash made with stored parameters `N=1024` still verifies (parameters are read from the string).
  - A malformed stored string returns false and does not throw.
  - `checkNewPassword("short")` returns the message; 12 characters returns null.
- [ ] **Step 2: Run** `npm test -- tests/unit/password.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement** with `promisify(scrypt)`, `maxmem: 64 * 1024 * 1024`.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat(auth): scrypt password hashing and auth policy`.

### Task 3: Staff accounts, sign-in, lockout, bootstrap, sessions

**Files:**
- Create: `src/server/auth/staff.ts`, `tests/fixtures/staff.ts`
- Modify: `src/server/services/dashboard.ts`
- Test: `tests/integration/staff.test.ts`

**Interfaces:**
- Consumes: Task 1 tables; Task 2 `hashPassword`, `verifyPassword`, `checkNewPassword` and constants.
- Produces:
  ```ts
  export interface Staff { id: string; username: string; displayName: string; mustChangePassword: boolean }
  signIn(db, username, password, now?: Date): Promise<{ staff: Staff; token: string } | null>
  getStaffBySession(db, token: string | undefined, now?: Date): Promise<Staff | null>
  signOut(db, token: string): Promise<void>
  createStaff(db, actor: Staff | null, input: { username; displayName; temporaryPassword }): Promise<Staff>
  resetStaffPassword(db, actor: Staff, userId: string, temporaryPassword: string): Promise<void>
  setStaffDisabled(db, actor: Staff, userId: string, disabled: boolean): Promise<void>
  changeOwnPassword(db, staff: Staff, current: string, next: string): Promise<{ token: string }>
  listStaff(db): Promise<(Staff & { disabled: boolean; lastLoginAt: string | null; createdAt: string })[]>
  ```
  - Fixture: `addStaff(db, { username = "ada", password = "correct horse battery" }) → { staff, token, cookie: "ns_staff=<token>" }`. It creates the account, clears `mustChangePassword`, and signs in.
- Rules:
  - Usernames are trimmed and lower-cased and must match `/^[a-z0-9._-]{3,40}$/` (`ValidationError("Usernames are 3–40 characters: letters, digits, dot, dash or underscore.")`).
  - A display name is 1–80 characters.
  - A duplicate username raises `ValidationError("That username is taken.")`.
  - The token is `randomBytes(32).toString("base64url")`; only `sha256Hex(token)` is stored.
  - `getStaffBySession` returns null when the session is past `expiresAt` (created + 7 d), idle more than 12 h, or the user is disabled. Otherwise it updates `lastSeenAt` when the stored value is older than 60 s.
  - **Sign-in, unknown user:** run `verifyPassword` against a fixed dummy hash (for equal timing) and return null.
  - **Sign-in, locked user** (`lockedUntil > now`): return null, even with the right password.
  - **Sign-in, wrong password:** `failedLogins + 1`; reaching 5 sets `lockedUntil = now + 15 min` and resets the counter to 0.
  - **Sign-in, success:** reset the counter, set `lastLoginAt`, create a session, and log activity (`kind: "staff"`, text `"<displayName> signed in"`, actorId).
  - **Bootstrap:** when the `staff_users` count is 0, `ADMIN_USERNAME` and `ADMIN_INITIAL_PASSWORD` are set, and the credentials match them (constant-time), create that account (`mustChangePassword: true`, display name = username), then continue as a success. On a unique-violation race, re-read and verify normally.
  - **Reset and disable:** reset sets `mustChangePassword` and deletes all of that user's sessions. Disabling deletes all of that user's sessions.
  - **Disable guards:** disabling yourself raises `ValidationError("You can't disable your own account.")`. Disabling the last enabled account raises `ValidationError("At least one staff account must stay enabled.")`.
  - **Changing your own password:** verify `current` (wrong → `ValidationError("Your current password is not right.")`), check the new one, require `next !== current` (`"Choose a password you haven't just used."`), clear `mustChangePassword`, delete all of the user's sessions, then create and return a new session.
  - Every management action writes `activity_log` (`kind: "staff"`, actorId = actor.id): `"<actor> added <name>"`, `"<actor> reset <name>'s password"`, `"<actor> disabled/re-enabled <name>"`, `"<name> changed their password"`.
  - `getDashboard` (the public overview feed) excludes `kind = "staff"` from recent activity, so sign-ins never show publicly.

- [ ] **Step 1: Write failing tests** (`now` injected; env stubbed with `vi.stubEnv`):
  - `"signs in with the right password and returns a working session"`.
  - `"wrong password, unknown user and disabled user all return null"`.
  - `"five failures lock the account for 15 minutes, even with the right password"`: at now+14 min it is still null; at now+16 min it signs in.
  - `"a session ends after 12 hours idle and after 7 days even when active"`.
  - `"first sign-in with the bootstrap variables creates a must-change account; ignored once an account exists"`.
  - `"two concurrent bootstrap sign-ins create one account"` (`Promise.all`).
  - `"resetting a password ends that user's sessions and forces a change"`.
  - `"changing your own password ends your other sessions but returns a new one"`.
  - `"you can't disable yourself or the last enabled account; disabling ends sessions"`.
  - `"usernames are case-insensitive and validated"`.
  - `"the public activity feed hides staff entries"`.
- [ ] **Step 2: Run** `npm test -- tests/integration/staff.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement** `src/server/auth/staff.ts` and the fixture.
- [ ] **Step 4: Run** the same command, then `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(auth): staff accounts, lockout, bootstrap and database sessions`.

### Task 4: Staff-session guard on the API, auth and staff routes, demo-reset flag

**Files:**
- Create: `src/server/auth/cookies.ts`
- Create: `src/app/api/v1/staff/login/route.ts`, `logout/route.ts`, `password/route.ts`
- Create: `src/app/api/v1/staff/users/route.ts`, `users/[id]/reset-password/route.ts`, `users/[id]/disable/route.ts`
- Modify:
  - `src/server/http.ts`
  - `src/server/validation.ts`
  - the five write routes (`certificates`, `certificates/[code]/revoke`, `demo/reset`, `evaluations`, `evidence/[id]`)
  - `src/lib/client/api.ts`
- Test: `tests/unit/cookies.test.ts`, `tests/integration/api.test.ts`, `tests/integration/staff-api.test.ts`

**Interfaces:**
- Consumes: Task 3 service and fixture.
- Produces:
  - `cookies.ts`:
    - `sessionCookie(token): string`
    - `clearedSessionCookie(): string` (`Max-Age=0`)
    - `readSessionToken(req: Request): string | undefined` (parses the `cookie` header)
    - `sameOrigin(req: Request): boolean` (true when `Origin` is absent or its host equals `new URL(req.url).host`, or equals the `x-forwarded-host` / `host` header when present)
  - `http.ts`:
    - `route<P>(fn: (req, params: P, staff: Staff | null) => Promise<unknown>, opts?: { staff?: boolean })`.
    - With `staff: true`, in this order: `sameOrigin` or 403 `cross_site_request`; then `getStaffBySession(await getDb(), readSessionToken(req))` or 401 `staff_session_required`; then a `mustChangePassword` account is refused with 403 `password_change_required`, **except** routes that pass `allowPasswordChange: true` (only `/staff/password` and `/staff/logout`).
    - `requirePasscode` and `passcodeMatches` are deleted; the `{ write }` option is removed.
  - Routes (all JSON; staff-guarded unless noted):
    - `POST /api/v1/staff/login` (no guard; `sameOrigin` still checked): body `{ username, password }` → `{ data: { mustChangePassword } }` with `Set-Cookie`; on failure 401 `sign_in_failed`.
    - `POST /api/v1/staff/logout` (allowPasswordChange) → deletes the session and clears the cookie.
    - `POST /api/v1/staff/password` (allowPasswordChange): `{ current, next }` → sets the new session cookie.
    - `POST /api/v1/staff/users`: `{ username, displayName, temporaryPassword }`.
    - `POST /api/v1/staff/users/[id]/reset-password`: `{ temporaryPassword }`.
    - `POST /api/v1/staff/users/[id]/disable`: `{ disabled: boolean }`.
    - The five existing write routes use `{ staff: true }` and pass `staff.id` on to the services (actor wiring finishes in Task 5; until then, ignore the third argument).
    - `POST /api/v1/demo/reset`: 403 `demo_reset_disabled` unless `process.env.ALLOW_DEMO_RESET === "1"`.
  - `api.ts`: the passcode code, `PASSCODE_EVENT` and `PasscodeRequest` are removed. On a 401 with code `staff_session_required`, run `window.location.assign("/admin/login?next=" + encodeURIComponent(location.pathname + location.search))`, then throw `ApiClientError`.

- [ ] **Step 1: Write failing tests.**
  - `cookies.test.ts`:
    - the cookie string has `HttpOnly; Path=/; SameSite=Lax; Max-Age=604800`;
    - `Secure` appears only when `NODE_ENV=production`;
    - parsing finds `ns_staff` among other cookies;
    - `sameOrigin` covers absent, equal and different `Origin`.
  - `api.test.ts`:
    - replace `"the demo passcode protects writes when set"` with `"writes need a staff session (401 staff_session_required) and work with one"`;
    - add `"a cross-site Origin is refused with 403"`;
    - add `"an account that must change its password gets 403 password_change_required"`;
    - change the other write tests to send `cookie` from `addStaff(await getDb())`;
    - change `"revoke then reset demo data"` to stub `ALLOW_DEMO_RESET=1`, and add `"demo reset is refused unless ALLOW_DEMO_RESET=1"`.
    - Remove the `DEMO_PASSCODE` `afterEach`.
  - `staff-api.test.ts`:
    - `"login sets the session cookie; a wrong password is 401 sign_in_failed with the generic message"`;
    - `"logout ends the session"`;
    - `"password change replaces the cookie and the old cookie stops working"`;
    - `"staff can add a colleague, reset their password and disable them"`;
    - `"management routes need a session"`.
- [ ] **Step 2: Run** `npm test -- tests/unit/cookies.test.ts tests/integration/api.test.ts tests/integration/staff-api.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the cookies module, the `route()` changes, the schemas (`loginBody`, `passwordChangeBody`, `staffCreateBody`, `tempPasswordBody`, `disableBody`), the routes, and `api.ts`.
- [ ] **Step 4: Run** the same command, then `npm test` and `npm run typecheck`. Expected: PASS and no type errors. `PasscodeDialog.tsx` may now fail typecheck: delete it and its mount in `src/app/layout.tsx` here, and delete `tests/e2e/passcode.spec.ts`.
- [ ] **Step 5: Commit** `feat(api): staff session replaces the demo passcode on every write`.

From this task until Task 9, the existing E2E specs cannot reset the demo data: the reset now needs a session and the flag. Don't run E2E in Tasks 5–8; Task 9 repairs the helpers and Task 13 the specs.

### Task 5: Certificates across framework versions; actors on writes

**Files:**
- Create: `tests/fixtures/frameworks.ts`
- Modify:
  - `src/server/services/evaluations.ts`, `certificates.ts`, `evidence.ts`, `devices.ts`
  - `src/app/api/v1/certificates/route.ts`
  - `src/server/validation.ts`
- Test: `tests/integration/cross-version.test.ts`, `tests/integration/services.test.ts`

**Interfaces:**
- Consumes: Task 1 `actorId` columns; Task 4 `staff` argument.
- Produces:
  - `runEvaluation(db, slug, opts?: { actorId?: string })`: same return shape. The supersede rule is replaced (below).
  - `issueCertificate(db, slug, opts?: { today?: string; actorId?: string; replace?: string })`.
    - Callers that pass `today` positionally today must switch to `opts.today`. Update the tests and the reports test.
  - `revokeCertificate(db, code, reason, actorId?)`.
  - `updateEvidence(db, id, patch, actorId?)`.
  - `CertificateView` gains `framework: string` (`` `${payload.frameworkCode} ${payload.frameworkVersion}` ``).
  - `certificateBody` = `slugBody.extend({ replace: z.string().trim().max(40).optional() })`.
  - Fixture: `activateVariant(db, version: string, mutate: (d: FrameworkDefinition) => void)`. It retires the active framework and inserts a structured clone with that version as active. Tests only; the real path is Task 7.
- Rules:
  - **Supersede rule:** inside the `runEvaluation` transaction, after writing the new evaluation, for each active certificate of the device:
    - load its framework definition through `certificates.evaluationId → evaluations.frameworkId → frameworks.definition`;
    - compute `evaluateDevice(input, thatDefinition).awardedGrade`;
    - if it differs from `cert.grade`, supersede the certificate with detail `` `Grade under ${framework} changed from ${old} to ${new} on re-evaluation` `` and `actorId`.
    - `gradeChanged` and `previousGrade` keep their meaning (comparison with the previous evaluation) for messages.
  - **Issuing:**
    - The device's completed evaluation must be under the active framework (`evaluation.frameworkId === active.id`), else `ValidationError("Re-run the evaluation under <code> <version> before issuing.")`.
    - If an active certificate exists whose framework version differs from the active one, and `opts.replace !== thatCode`, throw `ApiError(409, "confirm_replace", "This replaces <Grade> (<framework>, valid until <d Mon yyyy>) with <Grade> (<active framework>).", { code, grade, framework, expiresAt })`.
    - A same-version active certificate is superseded as today.
    - The `issued` and `superseded` events and the `activity_log` row carry `actorId`.

- [ ] **Step 1: Write failing tests** in `cross-version.test.ts`. Use the story device `hp-elitebook-x-g1a-14` after verifying its benchmark by lab, so it is Gold; issue a certificate. Then `activateVariant("1.1", …)` with the Gold band raised so the device scores Silver, and re-run its evaluation.
  - `"a re-evaluation under a new version keeps an older-version certificate valid"`: the certificate is still active and `verifyCertificateByCode` returns `valid`.
  - `"a data change that lowers the grade under the certificate's own version supersedes it"`: reject the benchmark; the certificate is superseded, and the event detail names NSF 1.0.
  - `"a data change that keeps the grade under the certificate's own version keeps it"`: switch the spec sheet from manufacturer to lab verification; the certificate stays active.
  - `"issuing over an older-version certificate needs confirmation naming it"`: without `replace` → `ApiError` 409 whose message contains `Gold (NSF 1.0` and `NSF 1.1`; with `replace: code` → the new certificate is active and the old one superseded with detail `Replaced by <new code>`.
  - `"issuing needs an evaluation under the active version"`: activate the variant without re-evaluating → `ValidationError`.
  - `"actors are recorded on activity and certificate events"`.
- [ ] **Step 2: Run** `npm test -- tests/integration/cross-version.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement**, and thread `staff.id` from the three routes (`evaluations`, `evidence/[id]`, `certificates` + revoke).
- [ ] **Step 4: Run** `npm test`. Expected: everything PASSES. The existing `"rejecting evidence after issue supersedes the certificate"` and `"re-issuing supersedes the previous certificate"` still pass unchanged apart from the `opts` signature.
- [ ] **Step 5: Commit** `feat(certificates): judge each certificate under its own framework version`.

### Task 6: Spec field catalogue and framework validation (pure)

**Files:**
- Create: `src/engine/spec-fields.ts`, `src/engine/frameworks/validate.ts`
- Test: `tests/unit/framework-validate.test.ts`

**Interfaces:**
- Produces:
  - `SPEC_FIELDS: Record<keyof SpecSnapshot, { label: string; kind: "number" | "boolean" | "enum" | "text"; values?: readonly string[]; unit?: string }>`.
    - Typed as a `Record` so a missing key is a type error.
    - Enum values come from the engine types: category, architecture, gpuClass, aiPlatform, rootOfTrust, remoteMgmt, epeat.
    - `ramType` and `securitySuite` are text.
  - `NORMALIZERS_FOR: Record<FieldKind, Normalizer["kind"][]>`: number → linear, log, inverse_linear, step; boolean → boolean; enum and text → enum_map, present.
  - `validateFramework(def: FrameworkDefinition, ctx: { publishedVersions: string[] }): { path: string; message: string }[]`. Paths use dots, e.g. `dimensions.1.criteria.0.normalizer.max`. Rules:
    - version non-empty, at most 20 characters, not in `publishedVersions`; name non-empty;
    - `certificateValidityMonths` an integer from 1 to 60; `sample === true`;
    - dimensions are exactly the five `DIMENSION_ORDER` keys, once each; integer weights ≥ 0 summing to 100;
    - each dimension has a criterion with weight > 0;
    - criterion keys: unique across the framework, matching `/^[a-z0-9_]+$/`; labels non-empty; integer weight ≥ 0;
    - the field is in `SPEC_FIELDS`, and the normaliser kind is allowed for the field's kind;
    - linear, log and inverse_linear need min < max (log also needs min > 0);
    - enum_map needs at least one entry, non-empty keys and scores 0–100; step needs at least one step with scores 0–100;
    - `appliesTo`, when present, is non-empty;
    - grades are exactly `GRADE_ORDER` in order; `minScore` 0–100 and strictly descending; Basic has `minScore` 0 and is not certifiable;
    - gates:
      - dimension_min has a valid dimension and min 0–100;
      - spec_min has a number field;
      - spec_true has a boolean field;
      - spec_in has an enum or text field and at least one value;
      - evidence has at least one type;
      - every gate has a non-empty label.
  - `nextVersion(v: string): string`: `"1.0"` → `"1.1"`, `"1.9"` → `"1.10"`, `"2"` → `"2.1"`.
  - `summarizeIssues(n)`: `"Fix 3 problems before previewing or publishing."` (singular for 1).

- [ ] **Step 1: Write failing tests:**
  - `"NSF 1.0 passes validation"`. If this fails because of a real field/normaliser pairing in NSF 1.0, widen `NORMALIZERS_FOR` and record a ledger ruling. Never edit NSF 1.0.
  - One test per rule group, each asserting the exact `path`: weights 99, min ≥ max, unknown field, boolean field with `log`, duplicate criterion key, non-descending bands, Basic certifiable, a spec_min gate on a boolean field, a version equal to a published one, `sample: false`.
  - `nextVersion` cases.
  - `SPEC_FIELDS` has all 28 `SpecSnapshot` keys.
- [ ] **Step 2: Run** `npm test -- tests/unit/framework-validate.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat(engine): spec field catalogue and framework validation`.

### Task 7: Criteria service and routes (draft, save, discard, preview, publish)

**Files:**
- Create: `src/server/services/criteria.ts`, `src/app/api/v1/frameworks/draft/route.ts`, `src/app/api/v1/frameworks/draft/publish/route.ts`
- Modify: `src/server/validation.ts`, `src/server/services/frameworks.ts`
- Test: `tests/integration/criteria.test.ts`, `tests/integration/criteria-api.test.ts`

**Interfaces:**
- Consumes: Task 5 `runEvaluation(db, slug, { actorId })`; Task 6 `validateFramework` and `nextVersion`; Task 8's archived filter (until Task 8 lands, use `isNull(devices.archivedAt)` directly here).
- Produces:
  ```ts
  listFrameworks(db): Promise<{ id; version; name; status; publishedAt: string | null; checksum }[]>   // active, draft, retired (newest first)
  getDraft(db): Promise<{ id; definition: FrameworkDefinition; issues: Issue[] } | null>
  createDraft(db, actor: Staff): Promise<{ id; definition }>      // ValidationError("A draft already exists. Open it or discard it first.")
  saveDraft(db, actor: Staff, definition: FrameworkDefinition): Promise<{ issues: Issue[] }>
  discardDraft(db, actor: Staff): Promise<void>
  previewDraft(db): Promise<{ rows: PreviewRow[]; counts: { up: number; down: number; same: number } }>
  publishDraft(db, actor: Staff, confirmVersion: string): Promise<{ version: string; reevaluated: number; counts }>
  type PreviewRow = { slug; name; active: { score; grade }; draft: { score; grade }; change: "up" | "down" | "same" }
  gradeChangeSummary(counts): string   // "3 devices change grade: 2 down, 1 up" | "1 device changes grade: 1 up" | "No device changes grade"
  getFrameworkByVersion(db, version)   // in frameworks.ts, for the read-only page
  ```
  - Routes:
    - `POST /api/v1/frameworks/draft` creates;
    - `PUT` with `{ definition }` saves (zod `frameworkDefinitionSchema` checks the structure, then `validateFramework` checks meaning; returns `{ issues }`);
    - `DELETE` discards;
    - `POST /api/v1/frameworks/draft/publish` with `{ confirmVersion }`.
    - All are `{ staff: true }`.
- Rules:
  - **createDraft** copies the active definition with `version = nextVersion(active.version)`.
  - **saveDraft** forces `code` to the active code, `sample = true` and `missingPolicy = "zero_and_flag"`; it writes the `code`, `version`, `name` and `checksum` columns from the definition; issues are returned and also stored nowhere (re-computed on read).
  - **previewDraft** and **publishDraft** throw `ValidationError(summarizeIssues(n))` when issues exist; publishDraft also requires `confirmVersion.trim() === draft.version` (`"Type the version label, <v>, to publish."`).
  - **previewDraft** is pure-engine over non-archived devices using each device's current inputs (`toSpecSnapshot` + `toEvidenceLevels`). Rows are ordered down-changes, then up-changes, then unchanged, each by name. Nothing is written.
  - **publishDraft** runs in one `db.transaction`:
    - lock the draft row `for update`;
    - old active → `retired`;
    - draft → `active`, `publishedAt = now`;
    - `runEvaluation(tx, slug, { actorId })` for every non-archived device;
    - activity `kind: "framework"`: `"<actor> published <name> v<version>: <gradeChangeSummary>"`.
  - Activity entries for create/discard: `"<actor> started draft v<version>"` / `"<actor> discarded draft v<version>"`.

- [ ] **Step 1: Write failing tests:**
  - `"a draft starts as a copy of the active version with the next version label"`.
  - `"only one draft at a time"`.
  - `"saving forces sample on and returns validation issues without refusing"`.
  - `"preview and publish refuse a draft with issues, listing the count"`.
  - `"preview lists grade changes first and writes nothing"`: raise Gold's minScore to 95 → the down count is at least 1; the evaluations count is unchanged.
  - `"publish needs the version typed exactly"`.
  - `"publish makes the draft active, retires the old version, re-scores every non-archived device and supersedes no certificate"`.
  - `"publish is all-or-nothing"`: `vi.spyOn` the evaluations module so `runEvaluation` throws on the third device; afterwards the draft is still a draft, 1.0 is still active, and no evaluation is under the draft id.
  - `"published versions can't be edited: saving when no draft exists is a 404"`.
  - In `criteria-api.test.ts`, the routes need a session and return the shapes above.
- [ ] **Step 2: Run** `npm test -- tests/integration/criteria.test.ts tests/integration/criteria-api.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Import `runEvaluation` through the module namespace (`import * as evaluations from "./evaluations"`) so the spy can intercept it.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(criteria): framework drafts, preview and atomic publish`.

### Task 8: Catalogue service and routes (create, edit, archive, add evidence)

**Files:**
- Create: `src/server/services/catalogue.ts`, `src/app/api/v1/devices/[slug]/archive/route.ts`
- Modify:
  - `src/app/api/v1/devices/route.ts` (+POST), `devices/[slug]/route.ts` (+PATCH), `devices/[slug]/evidence/route.ts` (+POST)
  - `src/server/services/devices.ts`, `analysis.ts`
  - `src/server/validation.ts`
- Test: `tests/integration/catalogue.test.ts`, `tests/integration/catalogue-api.test.ts`

**Interfaces:**
- Consumes: Task 5 `runEvaluation(…, { actorId })`; Task 6 `SPEC_FIELDS`.
- Produces:
  ```ts
  type DeviceInput = z.infer<typeof deviceInputSchema>  // vendor: { id } | { name, website?, country? }; name; model; category; releaseYear;
    // os; config?; priceUsd; priceDate; priceSourceUrl?; priceNote?; summary?; spec: every device_specs column except deviceId
    // (nullable as in schema; sourceUrls: url[] min 1; confidence: "high"|"medium"|"low"; confidenceNote?)
  createDevice(db, actor, input & { slug: string }): Promise<{ slug; evaluation }>
  updateDevice(db, actor, slug, input: DeviceInput): Promise<{ scoredChange: boolean; before: { score; grade } | null; after: { score; grade } | null }>
  setDeviceArchived(db, actor, slug, archived: boolean): Promise<void>
  addEvidence(db, actor, slug, input: { type; title?; issuer?; url?; sha256?; notes? }): Promise<{ evidence: EvidenceRow; reevaluation }>
  listCatalogue(db, f: { archived?: boolean; q?: string }): Promise<(DeviceSummary & { archived: boolean })[]>
  slugify(name: string): string   // in src/lib/format.ts: lower-case, non [a-z0-9] runs → "-", trimmed, max 80
  scoredFieldsChanged(a: SpecSnapshot, b: SpecSnapshot): (keyof SpecSnapshot)[]   // in src/engine/spec-fields.ts
  ```
  - `listDevices` and `loadCandidates` exclude archived devices (`isNull(devices.archivedAt)`).
  - `getDevice` still returns them, with `archivedAt: string | null` added to `DeviceDetail`.
  - `listDevices` takes `{ includeArchived?: boolean }` for internal use.
  - Routes:
    - `POST /api/v1/devices` with `{ slug, ...DeviceInput }`;
    - `PATCH /api/v1/devices/[slug]` with `DeviceInput` (a `slug` key in the body is a 400 `"The address of a device can't be changed."`);
    - `POST /api/v1/devices/[slug]/archive` with `{ archived }`;
    - `POST /api/v1/devices/[slug]/evidence`.
    - All are `{ staff: true }`; the existing GETs are unchanged.
- Rules:
  - Slugs match `/^[a-z0-9]+(-[a-z0-9]+)*$/`, are at most 80 characters and unique (`ValidationError("The address <slug> is already used by <name>.")`).
  - A new vendor gets `slugify(name)` as its slug, reusing an existing vendor with that slug.
  - Create inserts the device, specs and a spec_sheet evidence row (`status: "submitted"`, issuer = vendor name, url = first source URL, `demo: false`), then calls `runEvaluation`, all in one transaction.
  - Update writes all columns in one transaction and calls `runEvaluation` only when `scoredFieldsChanged(beforeSnapshot, afterSnapshot).length > 0` (category included).
  - Archive and restore set or clear `archivedAt` and keep evaluations and certificates.
  - `addEvidence` inserts `status: "submitted"` with title defaulting to `EVIDENCE_TYPE_LABEL[type]`, then re-evaluates. `sha256`, if given, matches `/^[0-9a-f]{64}$/i`.
  - Activity (`kind: "device"`, actorId):
    - `"<actor> added <name>"`
    - `"<actor> edited <name> (re-scored <old> → <new>)"` or `"<actor> edited <name>"`
    - `"<actor> archived <name>"` / `"restored <name>"`
    - `"<actor> added <evidence label> for <name>"` (kind `"evidence"`)

- [ ] **Step 1: Write failing tests:**
  - `"creating a device evaluates it and lists it publicly"`.
  - `"a duplicate slug is refused naming the device that has it"`.
  - `"sources are required"`.
  - `"editing price or summary does not re-evaluate; editing npuTops does, reporting before and after"`.
  - `"archived devices leave the catalogue, compare and procurement but their page data and certificates stay"`:
    - `listDevices` excludes it;
    - `compareBySlugs([archived, other])` throws `CompareError` "Unknown device";
    - `getDevice` returns `archivedAt`;
    - `verifyCertificateByCode` is still `valid`.
  - `"restore brings it back"`.
  - `"added evidence is submitted and re-grades the device"`.
  - API tests: create/patch/archive/evidence need a session; a PATCH with `slug` is a 400.
- [ ] **Step 2: Run** `npm test -- tests/integration/catalogue.test.ts tests/integration/catalogue-api.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(catalogue): create, edit, archive devices and add evidence`.

### Task 9: Admin shell, sign-in pages, staff and activity pages, E2E sign-in

**Files:**
- Create:
  - `src/server/auth/page.ts`, `src/proxy.ts`
  - `src/app/admin/layout.tsx`, `src/app/admin/login/page.tsx`
  - `src/app/admin/(staff)/layout.tsx`, `(staff)/page.tsx`, `(staff)/activity/page.tsx`, `(staff)/staff/page.tsx`, `(staff)/password/page.tsx`
  - `src/components/admin/{AdminNav,SignInForm,PasswordForm,StaffManager,SignOutButton,ConfirmDialog,DemoReset}.tsx`
  - `src/components/admin/safe-next.ts`
  - `tests/e2e/global-setup.ts`, `tests/e2e/admin-login.spec.ts`
- Modify: `playwright.config.ts`, `tests/e2e/helpers.ts`, `.gitignore` (nothing: `.data/` already ignored)
- Test: `tests/unit/safe-next.test.ts`, `tests/e2e/admin-login.spec.ts`

**Interfaces:**
- Consumes: Task 3 service; Task 4 routes and cookie helpers.
- Produces:
  - `requireStaffPage(opts?: { allowPasswordChange?: boolean }): Promise<Staff>`.
    - Wrapped in React `cache`.
    - Reads `(await cookies()).get(COOKIE_NAME)` and calls `getStaffBySession`.
    - With no staff → `redirect("/admin/login?next=…")`; for that path, read the `x-pathname` header that `src/proxy.ts` sets, falling back to `/admin`.
    - When `mustChangePassword` is set and `!allowPasswordChange` → `redirect("/admin/password")`.
  - `safeNext(raw: string | undefined): string`: returns raw only if it starts with `/admin` and not `//`; else `/admin`.
  - `ConfirmDialog` (client):
    - props `{ open; title; body: ReactNode; confirmLabel; typeToConfirm?: string; busy?; onConfirm; onCancel }`;
    - a native `<dialog>` styled like the old passcode dialog;
    - when `typeToConfirm` is set, a text input labelled `Type <value> to confirm` must match before the confirm button enables.
  - `src/proxy.ts`:
    - matcher `["/admin/:path*"]`;
    - always sets the request header `x-pathname`;
    - redirects to `/admin/login?next=<path>` when there is no `ns_staff` cookie and the path is not `/admin/login`.
  - Admin layout:
    - `metadata = { title: { template: "%s · Staff · Name Standard", default: "Staff · Name Standard" }, robots: { index: false, follow: false } }`.
    - The shell has the Wordmark + a "Staff" marker, nav (Overview `/admin`, Devices, Criteria, Certificates, Staff, Activity), and in a Suspense'd slot the display name + Sign out.
    - It does not render the public CabinetNav, CompareTray or footer.
  - Pages:
    - **Login:** username, password, the error copy on 401, `NO_ACCOUNT_NOTICE` when there are no staff and no bootstrap variables; on success `router.replace(mustChange ? "/admin/password" : safeNext(next))`.
    - **Password:** current, new, confirm; client check that they match (`"The two new passwords don't match."`).
    - **Overview:**
      - counts: devices in the catalogue, archived, evidence awaiting a decision, active certificates, and whether a draft exists, with a link;
      - the 10 most recent activity entries with actor names;
      - a "Demo data" section with `DemoReset` only when `ALLOW_DEMO_RESET === "1"`, with the confirmation "This restores the seed catalogue, criteria and certificates. Staff accounts are kept."
    - **Activity:** the last 100 entries — time, who ("System" when null), what.
    - **Staff:** the table from `listStaff` plus the add form; Reset password and Disable/Re-enable per row through `ConfirmDialog`; your own row shows "You" and no Disable.
  - E2E:
    - `playwright.config.ts` `webServer.env` adds `ADMIN_USERNAME: "e2e-admin"`, `ADMIN_INITIAL_PASSWORD: "e2e-initial-password"` and `ALLOW_DEMO_RESET: "1"`, and drops `DEMO_PASSCODE`.
    - It sets `globalSetup: "./tests/e2e/global-setup.ts"`.
    - `global-setup.ts`: try signing in with `E2E_STAFF_PASSWORD = "e2e-staff-password-1"`. On a 401, sign in with the initial password and POST `/api/v1/staff/password` to the staff password. Save the storage state to `.data/e2e-staff.json`.
    - `helpers.ts`: `resetDemo()` opens its own `request.newContext({ baseURL, storageState: ".data/e2e-staff.json" })`; `signInAsStaff(page)` loads that storage state into the page's context via `context.addCookies`. Export `STAFF_STATE` and `E2E_STAFF_PASSWORD`.

- [ ] **Step 1: Write failing tests:**
  - `safe-next.test.ts` cases: `/admin/devices` is kept; `//evil.com`, `https://x`, `/devices` and `undefined` all give `/admin`.
  - `admin-login.spec.ts`:
    - `"visiting /admin signed out lands on the login page"`;
    - `"a wrong password shows the generic error"`;
    - `"staff sign in, see their name, and sign out"` (use the staff password);
    - `"admin pages are not indexed"` (`meta[name=robots]` content contains `noindex`).
- [ ] **Step 2: Run** `npm test -- tests/unit/safe-next.test.ts` and `npx playwright test tests/e2e/admin-login.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the pages and components above.
- [ ] **Step 4: Run** both commands, then `npm test` and `npm run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(admin): staff sign-in, shell, overview, staff and activity pages`.

### Task 10: Admin certificates page and admin device page

**Files:**
- Create:
  - `src/app/admin/(staff)/certificates/page.tsx`, `src/app/admin/(staff)/devices/[slug]/page.tsx`
  - `src/components/admin/{AddEvidenceForm,ArchiveDevice}.tsx`
  - `tests/e2e/admin-certify.spec.ts`
- Modify:
  - `src/components/device/HallmarkConsole.tsx` (adds `mode: "public" | "staff"`, the replace confirmation and the cross-version display)
  - `src/components/certify/*` (stay in use by admin)
- Test: `tests/e2e/admin-certify.spec.ts`, `tests/unit/evidence-message.test.ts` (unchanged)

**Interfaces:**
- Consumes: Task 5 `confirm_replace` and `CertificateView.framework`; Task 8 `archivedAt`; Task 9 `requireStaffPage` and `ConfirmDialog`.
- Produces:
  - `HallmarkConsole` props gain `mode` and `evaluationFramework: string`; `CertificateFacts` gains `framework`.
    - `valid` becomes `cert.status === "active" && !expired` (the grade-equality check goes).
    - When `valid && cert.framework !== evaluationFramework`, show under the strip: `Certified <Grade> under <cert.framework> · scores <Grade> under <evaluationFramework>`.
    - In `"staff"` mode, the Issue certificate button stays (shown when certifiable and the valid certificate is absent or from an older version), along with Re-run evaluation and the strike animation. A 409 `confirm_replace` opens `ConfirmDialog` with the server message and re-posts with `replace: details.code`.
    - In `"public"` mode both action buttons are absent; the download links stay.
  - `/admin/devices/[slug]`:
    - header: name, maker, archived badge, View public page, Edit, Archive/Restore (via `ConfirmDialog`: "Archive <name>? It leaves the public catalogue. Its certificates stay verifiable until they expire or are revoked.");
    - the Hallmark console in staff mode;
    - the evidence list with the existing `EvidenceActions` and `AddEvidenceForm` (type, title, issuer, URL, SHA-256, notes);
    - the latest score breakdown, reusing `DimensionLedger`.
  - `/admin/certificates`: the evidence queue (moved from public Certify, with `EvidenceQueueActions`) plus the full register with Revoke (`RevokeCertificate`); queue device links go to `/admin/devices/<slug>`.

- [ ] **Step 1: Write failing E2E** `admin-certify.spec.ts` (staff signed in; `resetDemo` before each):
  - `"verifying evidence in the admin queue re-grades the device"`: on `/admin/certificates`, Verify by lab for the HP EliteBook benchmark → the admin device page shows Gold.
  - `"staff issue and revoke a certificate"`: issue on `/admin/devices/hp-elitebook-x-g1a-14` after verification → the code appears; Revoke from `/admin/certificates` → state Revoked.
  - `"staff add evidence to a device"`.
- [ ] **Step 2: Run** `npx playwright test tests/e2e/admin-certify.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** that spec, then `npm test` and `npm run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(admin): certificates desk and device page with staff hallmark actions`.

### Task 11: Admin device list, create and edit forms

**Files:**
- Create:
  - `src/app/admin/(staff)/devices/page.tsx`, `devices/new/page.tsx`, `devices/[slug]/edit/page.tsx`
  - `src/components/admin/DeviceForm.tsx` (client), `src/components/admin/device-form.ts` (pure helpers: initial values from `DeviceDetail`, a form → `DeviceInput` mapper)
  - `tests/e2e/admin-devices.spec.ts`
- Test: `tests/unit/device-form.test.ts`, `tests/e2e/admin-devices.spec.ts`

**Interfaces:**
- Consumes: Task 8 routes, `slugify` and `scoredFieldsChanged`; Task 6 `SPEC_FIELDS` (labels, units, enum values → select options using `valueLabel`).
- Produces:
  - **List page:**
    - table: name, maker, category, score, grade mark, certificate code, status (Archived);
    - text search (`q`) and a Show archived toggle (`?archived=1`);
    - New device button.
  - **DeviceForm:**
    - sections: identity, price, summary, specifications, sources and confidence;
    - maker is a select of vendors plus "Add a maker…" (which reveals name and website);
    - slug only on create, pre-filled from `slugify(name)` until edited by hand, with the hint "Used in the device's web address and certificate links. It can't be changed later.";
    - sources: a repeatable URL list (at least one);
    - booleans: three-way select (Yes / No / Not stated);
    - enums: a select including "Not stated";
    - before saving an edit, it shows `This change affects scoring: <labels>. The device will be re-scored.` or `This change doesn't affect scoring.` (from `scoredFieldsChanged`);
    - after saving it navigates to the admin device page and shows a notice: `Saved. Re-scored <old> → <new> (<Grade>).` or `Saved.`;
    - server field errors are mapped with the existing `mapDetails`.
  - `toDeviceInput(form) / fromDevice(detail)` round-trip in `device-form.ts`.

- [ ] **Step 1: Write failing tests:**
  - unit: `"fromDevice → toDeviceInput round-trips a seed device"` and `"empty optional fields become null, not empty strings"`.
  - E2E:
    - `"staff add a device and it appears in the public catalogue with a grade"`;
    - `"editing NPU TOPS warns it affects scoring and re-scores"`;
    - `"archiving removes a device from /devices; restoring brings it back"`;
    - `"the slug can't be edited after creation"` (no slug input on the edit page).
- [ ] **Step 2: Run** `npm test -- tests/unit/device-form.test.ts` and `npx playwright test tests/e2e/admin-devices.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** both, then `npm test` and `npm run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(admin): device catalogue list and forms`.

### Task 12: Admin criteria pages (versions, draft editor, preview, publish)

**Files:**
- Create:
  - `src/app/admin/(staff)/criteria/page.tsx`, `criteria/draft/page.tsx`, `criteria/draft/preview/page.tsx`, `criteria/[version]/page.tsx`
  - `src/components/admin/criteria/{DraftEditor,FrameworkFields,DimensionEditor,CriterionRow,NormalizerFields,GradeEditor,GateRow,IssueList,PublishPanel}.tsx`
  - `src/components/admin/criteria/edit.ts` (pure immutable updaters)
  - `tests/e2e/admin-criteria.spec.ts`
- Test: `tests/unit/criteria-edit.test.ts`, `tests/e2e/admin-criteria.spec.ts`

**Interfaces:**
- Consumes: Task 7 service and routes; Task 6 `validateFramework`, `SPEC_FIELDS` and `NORMALIZERS_FOR`; the public `CriteriaTable` and `GradeList` for read-only views.
- Produces:
  - `edit.ts`:
    - `setAt(def, path, value)`;
    - `addCriterion(def, dimIndex)` (key `new_criterion_<n>`, the first number field, weight 0, `linear 0–1`);
    - `removeCriterion`, `moveCriterion(def, dim, from, to)`, `addGate(def, gradeIndex, kind)`, `removeGate`;
    - `defaultNormalizer(kind)`, and `changeField(def, dim, crit, field)`, which resets the normaliser to the first allowed kind when the current one isn't allowed.
  - **Criteria page:** the active version (read-only, linked to `/admin/criteria/<version>`), the draft with Open and Discard (ConfirmDialog), or "Start a draft" (POST then go to the draft), and retired versions.
  - **DraftEditor:**
    - holds `FrameworkDefinition` state;
    - validates live with `validateFramework` and shows an `IssueList` that links each issue to its field id (`field-<path>`);
    - Save posts PUT;
    - the version label, name and validity are editable; "Sample criteria" is shown as a locked, checked control with the note `Stays on while certificates are specimens.`;
    - dimension weights show a running total (`Total 100%` or `Total 95% — must be 100%`);
    - each criterion row: label, key, field (select from `SPEC_FIELDS`), weight, unit, applies-to (CheckChips of categories), and normaliser fields per kind (min/max; a key → points table for enum_map with "add value"; a thresholds table for step);
    - grades: minimum score and certifiable (both disabled for Basic) and a gates list with add-by-kind and per-kind fields;
    - Preview is disabled while there are issues or unsaved changes.
  - **Preview page:** `gradeChangeSummary` as the heading line; a table of device, score and grade under active vs draft, with the change shown in words ("Down: Gold → Silver"); the `PublishPanel` with `ConfirmDialog typeToConfirm={version}` and the body `"Publishing makes v<version> active and re-scores every device. Existing certificates stay valid until they expire."`; on success, go to `/admin/criteria` with a notice.
  - `[version]` page: the read-only definition, with `notFound()` for an unknown version.

- [ ] **Step 1: Write failing tests:**
  - unit:
    - `"changeField resets a normaliser the new field can't use"`;
    - `"moveCriterion reorders within a dimension"`;
    - `"setAt updates one nested value without mutating the original"`.
  - E2E:
    - `"staff start a draft, raise the Gold minimum, preview the grade changes and publish"`: after publishing, `/evaluate` shows `NSF v1.1`, and a previously issued certificate still verifies `Valid` at `/verify/<code>`.
    - `"a draft with weights that don't add up can be saved but not previewed"`.
    - `"discarding a draft returns to the active version only"`.
- [ ] **Step 2: Run** `npm test -- tests/unit/criteria-edit.test.ts` and `npx playwright test tests/e2e/admin-criteria.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** both, then `npm test` and `npm run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(admin): scoring criteria drafts, preview and publish`.

### Task 13: Public site read-only

**Files:**
- Modify:
  - `src/app/(platform)/page.tsx` (drop `ResetDemo`), `devices/[slug]/page.tsx`, `evaluate/page.tsx`, `certify/page.tsx`
  - the existing E2E specs that use public write controls: `certify`, `device-evaluation`, `demo-flow`, `review-fixes`, `evaluate`, `overview`
- Delete:
  - `src/components/shell/ResetDemo.tsx`, `src/components/device/RerunEvaluation.tsx`, `src/components/evaluate/RunEvaluation.tsx`
  - any orphaned imports
- Create: `tests/e2e/public-read-only.spec.ts`
- Test: that file plus the updated specs

**Interfaces:**
- Consumes: Task 10 `HallmarkConsole mode="public"` and the cross-version line.
- Produces:
  - **Device page:** `HallmarkConsole mode="public"`; the evidence list without `EvidenceActions`; "not evaluated yet" text without a button; when `archivedAt` is set, a notice under the title: `This device has been withdrawn from the catalogue. Its certificates stay verifiable until they expire or are revoked.`
  - **Evaluate page:** the "Run an evaluation" panel becomes "Recent evaluations" only, with the lead copy adjusted ("Every rule on this page is read from the published framework…" stays).
  - **Certify page:** lead `Check any certificate exactly as the public does, and see the register of certificates issued.`; the evidence queue and Revoke are removed; the register and verify-by-code stay.
  - **Updated E2E specs:**
    - Specs that clicked public write controls now sign in with `signInAsStaff(page)` and use the admin pages from Task 10.
    - Assertions about public pages stay public.
    - The demo-flow story becomes: admin verify → admin issue → public `/verify/<code>` shows Valid.

- [ ] **Step 1: Write failing E2E** `public-read-only.spec.ts`:
  - `"no public page offers a write control"`: visit `/`, `/devices/hp-elitebook-x-g1a-14`, `/evaluate`, `/certify` and `/compare` signed out; assert no buttons named `/Issue certificate|Re-run evaluation|Run evaluation|Verify by|Reject|Revoke|Reset demo/`.
  - `"write APIs refuse visitors"`: POST `/api/v1/evaluations` without a cookie → 401 `staff_session_required`.
  - `"an archived device's page says it was withdrawn"`.
- [ ] **Step 2: Run** `npx playwright test tests/e2e/public-read-only.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement**, and update the listed specs.
- [ ] **Step 4: Run** `npx playwright test` (the whole E2E suite), `npm test`, `npm run typecheck` and `npm run lint`. Expected: all PASS. Lint must report no new errors; record the pre-existing report errors as unchanged.
- [ ] **Step 5: Commit** `feat(public): read-only public site; write actions live in staff admin`.

### Task 14: Docs, environment, final verification

**Files:**
- Modify: `.env.example`, `docs/API.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/DEPLOYMENT.md`, `docs/TESTING.md`, `README.md` (only where it mentions the passcode)
- Test: `tests/unit/docs.test.ts` (unchanged; must still pass)

**Interfaces:** none new.

- [ ] **Step 1: Update `.env.example`.** Remove `DEMO_PASSCODE`. Add `ADMIN_USERNAME=`, `ADMIN_INITIAL_PASSWORD=` (comment: "first staff account; used only while no account exists; must be changed at first sign-in") and `ALLOW_DEMO_RESET=` (comment: "1 shows Reset demo data in admin; leave empty in production").
- [ ] **Step 2: Update the docs.**
  - **API.md:** the staff session, error codes, new routes, and that the passcode has gone.
  - **DATABASE.md:** new tables and columns, plus migration 0002.
  - **DEPLOYMENT.md:**
    - set `ADMIN_USERNAME` and `ADMIN_INITIAL_PASSWORD` in Vercel, run `npm run db:migrate` against Supabase before deploying, then sign in at `/admin` and change the password;
    - remove `DEMO_PASSCODE`;
    - keep `ALLOW_DEMO_RESET` unset.
  - **TESTING.md:** new test files and counts.
  - **ARCHITECTURE.md:** the admin area and the auth flow.
- [ ] **Step 3: Run** `npm test`, `npm run typecheck`, `npm run lint`, `npm run build` (from Bash with `DATABASE_URL=`) and `npx playwright test`. Expected: all green. Write the final counts into TESTING.md.
- [ ] **Step 4: Commit** `docs: staff admin — sign-in, catalogue, criteria, deployment steps`.
