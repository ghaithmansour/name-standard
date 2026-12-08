# Staff admin: login, device catalogue and scoring criteria — design

Date: 2026-12-08 · Status: approved 2026-12-08 · Builds on `2026-12-04-name-standard-platform-design.md`

## 1. Intent

Name Standard staff will use the platform day to day to run the device catalogue and the standard itself. Today anything that changes data sits on the public site behind one shared demo passcode, devices come only from seed data, and the scoring criteria can only be changed in code. This adds a staff admin area, behind a username and password, where staff:

1. sign in with their own account;
2. manage the device catalogue (add, edit, archive devices and their evidence);
3. manage the scoring criteria (draft a new framework version, preview its effect, publish it);
4. do every other data-changing action that is public today (decide evidence, re-run evaluations, issue and revoke certificates).

The public site becomes read-only. Every change made in admin is recorded against the staff member who made it.

## 2. Goals, non-goals, anti-goals

Goals
- Username/password login with named staff accounts; staff can add colleagues, reset their passwords and disable accounts.
- Device catalogue: list (including archived), create, edit specs and sources, archive/restore, add evidence items, decide evidence.
- Scoring criteria: one editable draft version at a time, a preview of how every device would score under it, publish to make it active.
- All writes move from the public site into admin; the public site keeps browsing, compare, decide, procure, reports and certificate verification.
- An audit trail naming who did what, visible in admin.

Non-goals (this MVP)
- Roles or permissions: one staff role; every signed-in staff member can do everything (user decision, 2026-12-08).
- A second approver for publishing criteria or issuing certificates.
- Transition deadlines that lapse old-version certificates (possible later; see §5.3).
- Real (non-specimen) certificates. Every certificate stays a specimen in this release (user decision, 2026-12-08): the sealed `specimen: true`, the specimen notices on the device and verify pages, the "demonstration service" footer and the PDF's SPECIMEN mark are unchanged. Going live is a later project.
- Removing the demo data. The current demo evidence ("Demo laboratory") and specimen certificates stay until real criteria are published (user decision, 2026-12-08); a one-time "remove demo data" step belongs to the going-live project.
- Self-service password reset by email, two-factor login, single sign-on.
- Manufacturer or public accounts; evidence file uploads (evidence stays metadata + URL + hash).
- Adding new spec fields from admin. A criterion can only read a field the system already stores (`SpecSnapshot`); new fields need a code change.

Anti-goals (failure even if it "works")
- A published criteria version or an issued certificate that can be changed afterwards. Published versions are read-only; certificates stay sealed.
- Publishing criteria that silently withdraws manufacturers' certificates.
- A device spec without a source shown as fact.
- Any data-changing action reachable without a valid staff session, including by calling the API directly.
- Deleting a device in a way that deletes its certificates (the schema cascades today).

## 3. Decisions already made with the user

| Question | Decision |
|---|---|
| Who uses admin | Name Standard staff, day to day, for real operations |
| Public write actions | Move into admin; public site read-only |
| Certificates when new criteria are published | Stay valid until they expire, tied to the version they were issued under; devices are re-scored under the new version at once; new certificates only under the new version |
| Roles | One staff role for now |
| Architecture | An `/admin` section inside the current Next.js app, own login, database-backed sessions |
| Specimen certificates | Every certificate stays a specimen for now; real certificates are a later going-live project |
| Demo data | Kept until real criteria are published |

## 4. Approaches considered

- **A. `/admin` inside the current app (chosen).** Shares database, engine and PDF code; one deployment; tests keep the in-memory PGlite database. Every admin page and action checks the session.
- **B. Separate admin app on its own domain.** Two deployments to keep in step and shared code to split into a package; no benefit at this team size.
- **C. Hosted login (Supabase Auth) or a login library.** Supabase Auth is email-first, not username-based, and does not run against the PGlite database used by tests and local runs; login libraries add a dependency of unproven compatibility with Next 16.5.

## 5. Design

### 5.1 Accounts and sessions

- Table `staff_users`: id, `username` (unique, compared case-insensitively, stored lower-case), `display_name`, `password_hash`, `must_change_password`, `disabled_at`, `failed_logins`, `locked_until`, `last_login_at`, `created_at`, `created_by`.
- Passwords: Node's built-in `crypto.scrypt` with a per-user random salt, stored as one encoded string (algorithm, parameters, salt, hash) so parameters can be raised later; compared with `timingSafeEqual`. Minimum length 12. No new dependency.
- Table `staff_sessions`: id, `token_hash` (SHA-256 of a random 32-byte token; the raw token lives only in the cookie), `user_id`, `created_at`, `expires_at`, `last_seen_at`. Sessions end after 12 hours idle or 7 days absolute, on sign-out, when the account is disabled, and (all sessions of that user) when its password is changed or reset.
- Cookie `ns_staff`: `HttpOnly`, `Secure` in production, `SameSite=Lax`, `Path=/`.
- Login lockout: 5 failed attempts on a username locks it for 15 minutes. The error message is the same for an unknown username, a wrong password, a disabled account and a locked one ("Username or password is not right, or the account is locked. Try again in 15 minutes or ask a colleague.") — no account enumeration.
- First account: when `staff_users` is empty and `ADMIN_USERNAME` and `ADMIN_INITIAL_PASSWORD` are set, the first sign-in with those credentials creates that account with `must_change_password`. Without them, admin shows a short "no staff account yet" notice naming the two variables. After the first account exists the variables are ignored.
- Staff management (any staff member): list accounts, add one (username, display name, temporary password → must change at first login), reset a colleague's password (same), disable/re-enable (never your own account; never the last enabled account), change own password.
- Follow `node_modules/next/dist/docs/app/guides/authentication.md` (Next 16.5): the authoritative check lives in a server-only data-access helper (`requireStaff()`) called by every admin page, server action and write API route; `proxy.ts` may add an optimistic redirect to `/admin/login` but is never the only check.
- Writes made with the session cookie also check the `Origin` header matches the site (defence against cross-site requests in addition to `SameSite=Lax`).

### 5.2 Device catalogue

- `/admin/devices`: table of all devices with grade, score, certificate state and an Archived filter; search by name/maker.
- Create and edit form, grouped as the device page reads: identity (maker — pick an existing vendor or add one —, name, model, category, release year, OS, configuration), price (USD, price date, source URL, note), summary, specifications (every `device_specs` column, with units and the allowed values for the enum fields), sources (one or more URLs, required) and confidence (high/medium/low + note).
- Slug: proposed from the name on the create form (editable there), fixed once the device is created — certificates, QR links and public URLs use it, so no renames or redirects.
- Saving a change to any scored field (`SpecSnapshot` fields or category) re-evaluates the device under the active version in the same transaction; non-scored edits (price, summary, sources, descriptive fields) do not. The form says which kind of change it is about to make before saving, and shows the before/after score and grade after.
- New devices are evaluated on creation.
- Archive instead of delete. `devices.archived_at`: archived devices disappear from the public catalogue, compare, decide and procure, keep their evaluations, and their certificates stay verifiable until they expire or are revoked. Restore brings them back. There is no hard delete in the UI.
- Evidence on the device's admin page: add an item (type, issuer, URL, optional SHA-256, initial status Submitted), and the existing decisions (verify by manufacturer/lab, mark pending, reject) moved from the public device page.

### 5.3 Scoring criteria (framework versions)

- `/admin/criteria`: the active version (read-only), the retired versions (read-only), and the draft if one exists.
- **Create draft:** copies the active definition into a new `frameworks` row with status `draft` and a proposed next version (e.g. 1.0 → 1.1, editable). At most one draft at a time (partial unique index on `status = 'draft'`).
- **Edit draft** (structured form, not raw JSON):
  - framework: version label, name, certificate validity in months. The "sample criteria" flag is shown but stays on in this release, since every certificate remains a specimen (§2);
  - dimensions: label and weight (integers summing to 100); dimension keys are fixed (the five `DimensionKey`s);
  - criteria within a dimension: add, remove, reorder; label, field (choose from `SpecSnapshot` fields), weight, unit, applies-to categories, and normaliser with the parameters its kind needs (linear/log/inverse-linear min–max, boolean, present, enum map values → points, step thresholds). The field list constrains which normaliser kinds are offered (numeric fields: linear/log/inverse-linear/step; boolean fields: boolean; text/enum fields: enum map/present);
  - grades: score band minimums (descending, Basic fixed at 0), certifiable flag (Basic fixed to not certifiable), and gates — add, remove, edit — for each of the five gate kinds with their parameters and a label.
- **Validation** on every save, shown inline: weights sum to 100 per framework; each dimension has at least one criterion with weight > 0; band minimums strictly descending; normaliser min < max; enum map keys non-empty; gate fields exist; version label unique and different from published ones. A draft that fails validation can be saved but not previewed or published.
- **Preview:** scores every non-archived device under the draft (pure engine, nothing written) and lists score and grade under the active version and under the draft, with grade changes first and a count ("3 devices change grade: 2 down, 1 up").
- **Publish:** in one transaction — draft becomes `active` with `published_at`, the old active becomes `retired`, every non-archived device is re-evaluated under the new version, an activity entry records who published. Certificates are **not** superseded by publishing (user decision): each stays valid until it expires, tied to the version it was issued under. A confirmation step shows the preview counts and requires typing the version label.
- **Discard draft:** deletes the draft row (it was never referenced).
- Published and retired versions can never be edited; their checksums stay as sealed in evaluations and certificates.

### 5.4 Certificates under more than one version

This follows from the "stay valid" decision and changes existing behaviour:

- Today `runEvaluation` supersedes a device's active certificate whenever the new grade differs from the previous evaluation's. After a publish that comparison would cross versions and would withdraw certificates the user decided must stay valid. New rule: when a device is re-evaluated because **its own data changed** (spec edit, evidence decision, manual re-run), each active certificate is checked against **its own version's** criteria using the device's new inputs (retired definitions remain in the database); it is superseded only if the grade under that version would now differ. Publishing never supersedes.
- Issuing a certificate requires the device's current evaluation to be under the active version (it always is after publish, since publish re-evaluates everything).
- A device keeps at most one active certificate. Staff may issue a new-version certificate to a device that still holds a valid older-version one; the confirmation step names what it replaces, e.g. "This replaces Gold (NSF 1.0, valid until 7 Dec 2028) with Silver (NSF 1.1)", and the older one is superseded with that reason and the staff member recorded.
- Public device page: when the active certificate's version differs from the active version, show both, e.g. "Certified Gold under NSF 1.0 · scores Silver under NSF 1.1".
- Public verification is unchanged: a certificate verifies against its sealed record, whatever the active version.

### 5.5 What moves off the public site

| Public today | After |
|---|---|
| Device page: evidence decisions, Re-run evaluation, Issue certificate | Removed from public; on the device's admin page |
| Certify page: evidence queue, register with Revoke, verify by code | Public page keeps a read-only certificate register (valid certificates and their states) and verify-by-code; queue and Revoke move to `/admin/certificates` |
| Overview: Reset demo data | Moves to admin (see below) |
| Passcode dialog, `DEMO_PASSCODE`, `x-demo-passcode` | Removed; replaced by the staff session |

- Write API routes keep their paths (`/api/v1/...`) but require a staff session instead of the passcode (401 `staff_session_required` without one). Admin pages may use server actions instead; whichever is used, the same `requireStaff()` check runs.
- **Demo reset** (builder/my call, see §8): kept in admin under a "Demo data" section only when `ALLOW_DEMO_RESET=1`; it restores the seed catalogue, framework and certificates but never touches staff accounts or sessions. Off by default, so production staff cannot wipe the real catalogue by accident; on for local runs and E2E.

### 5.6 Audit trail

- `activity_log` gains `actor_id` (nullable → system/seed). Admin writes record the staff member. `certificate_events` gains `actor_id` too (issued, revoked, superseded-by-staff-action).
- Admin home shows recent activity with names. The public overview keeps its activity feed without staff names.
- New event kinds: staff sign-in, account created/disabled/password reset, device created/edited/archived/restored, evidence added, framework draft created/discarded/published.

### 5.7 Admin look and navigation

- Same visual system as the public site (white ground, Hallmark components), with its own shell: wordmark + "Staff" marker, nav (Overview, Devices, Criteria, Certificates, Staff, Activity), the signed-in name and Sign out. Builder's call on layout within that.
- Public header gains no admin link; staff go to `/admin` directly. `/admin` pages are excluded from search indexing (`robots: noindex`).

## 6. Constraints

- Next.js 16.5 App Router conventions as installed (read the bundled docs before writing code; `proxy.ts` not `middleware.ts`); Drizzle migrations for the new tables/columns; PGlite for tests and local; Supabase Postgres in production (transaction pooler, `max_pipeline: 1`).
- No new runtime dependencies for auth or hashing.
- Engines stay pure; criteria stay data; nothing grade-specific hard-coded in UI.
- TDD for every behaviour; unit tests for hashing, sessions, lockout, draft validation, the cross-version supersede rule; integration tests for publish and catalogue edits; E2E for login, device edit, criteria draft → preview → publish, and that the public site has no write controls.
- Commits carry no assistant attribution; `.claude/` never committed.

## 7. Left to the builder

Page layouts and component breakdown inside admin; server actions vs. API routes per screen; how the structured criteria form is split across steps; exact copy (following the site's plain, sentence-case voice); migration ordering; how E2E signs in (a seeded staff account via the bootstrap variables is expected).

## 8. Calls I made (for the user to check)

1. Archive, never delete, devices — certificates must stay verifiable and the schema cascades deletes.
2. Demo reset only when `ALLOW_DEMO_RESET=1`, off in production by default.
3. Staff can add evidence items (not only decide them), since running the catalogue day to day needs it.
4. Slug set on the create form and fixed once the device exists.
5. Lockout after 5 failures for 15 minutes; sessions 12 h idle / 7 days absolute; passwords ≥ 12 characters.
6. First account from `ADMIN_USERNAME` / `ADMIN_INITIAL_PASSWORD`, must change password at first sign-in.
7. Publishing re-evaluates all non-archived devices inside the publish transaction (17 devices today; revisit if the catalogue grows into the thousands).
8. Issuing over a valid older-version certificate is allowed after a confirmation naming what it replaces (one active certificate per device stays).
9. The "sample criteria" flag is locked on in the criteria editor, so criteria and certificates never disagree about being samples.
