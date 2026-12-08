# API reference — `/api/v1`

JSON over HTTPS. All keys are camelCase; money is whole US dollars; dates are `YYYY-MM-DD`. The responses below were captured from the running application with the seed data.

## Conventions

**Success:** `200 { "data": … }`. PDF endpoints return the file itself.

**Error:** `{ "error": { "code", "message", "details"? } }`

| HTTP | `code` | When |
|---|---|---|
| 400 | `invalid_request` | Body or query failed validation, malformed JSON, invalid comparison (fewer than 2, more than 4, duplicates or an unknown device), or out-of-range procurement values |
| 401 | `staff_session_required` | A *write* request has no valid staff session. Message: `Sign in to staff admin to do this.` |
| 401 | `sign_in_failed` | Sign-in failed. One message for an unknown username, a wrong password, a disabled account and a locked account |
| 403 | `password_change_required` | The account must change its temporary password first; only password change and sign-out are allowed |
| 403 | `cross_site_request` | `Origin` is present and differs from the request host |
| 403 | `demo_reset_disabled` | `POST /demo/reset` called while `ALLOW_DEMO_RESET` is not `1` |
| 404 | `not_found` | Unknown device, evaluation, evidence, certificate, procurement analysis or report kind |
| 409 | `not_certifiable` | Certificate requested for a device graded Basic |
| 409 | `draft_exists` | `POST /frameworks/draft` while a draft already exists. Message: `A draft already exists. Open it or discard it first.` |
| 409 | `confirm_replace` | Issuing would replace a valid certificate from an older framework version; `details` is `{ code, grade, framework, expiresAt }`. Repeat the request with `replace` set to that certificate's code |
| 500 | `internal` | Unexpected server error (details are logged, not returned) |

Validation errors list each problem in `details`:

```json
{ "error": { "code": "invalid_request", "message": "slugs: Choose at least 2 devices to compare.",
  "details": [{ "path": "slugs", "message": "Choose at least 2 devices to compare." }] } }
```

## Staff session

Every endpoint marked *write* needs a signed-in staff session. The old shared demo passcode (`DEMO_PASSCODE`, header `x-demo-passcode`) has been removed and is ignored.

- `POST /staff/login` with `{ "username", "password" }` sets the cookie `ns_staff` (`HttpOnly`, `Path=/`, `SameSite=Lax`, `Max-Age=604800`, plus `Secure` in production) and returns `{ "data": { "mustChangePassword": boolean } }`. The cookie holds a random token; the database stores only its SHA-256 hash.
- Sessions end after 12 hours idle or 7 days absolute, on sign-out, when the account is disabled, and when its password changes or is reset.
- Five failed attempts on a username lock it for 15 minutes. Every failure returns the same `401 sign_in_failed`: `Username or password is not right, or the account is locked. Try again in 15 minutes or ask a colleague.`
- Passwords are at least 12 characters.
- On a write request, if `Origin` is present it must match the request host, otherwise `403 cross_site_request`. Requests without `Origin` (scripts, `curl`) pass this check but still need the cookie.
- An account flagged `must_change_password` (a new account, a reset, or the bootstrap account) gets `403 password_change_required` on everything except `POST /staff/password` and `POST /staff/logout`.
- First account: while `staff_users` is empty and `ADMIN_USERNAME` and `ADMIN_INITIAL_PASSWORD` are set, signing in with those values creates the account with `must_change_password`. Afterwards the variables are ignored.

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Liveness, database mode and active framework |
| GET | `/devices` | Device catalogue with current score and grade (archived devices are not listed) |
| POST | `/devices` | *write.* Create a device and evaluate it |
| GET | `/devices/{slug}` | Device detail: specs, evidence, evaluation trace, certificate |
| PATCH | `/devices/{slug}` | *write.* Edit a device; re-scores it when a scored field changes |
| POST | `/devices/{slug}/archive` | *write.* Archive or restore a device |
| GET | `/devices/{slug}/evidence` | Evidence items for a device |
| POST | `/devices/{slug}/evidence` | *write.* Add an evidence item (status Submitted) |
| GET | `/frameworks/active` | Active framework, including its full definition and checksum |
| POST | `/frameworks/draft` | *write.* Create the draft from the active version |
| PUT | `/frameworks/draft` | *write.* Save the draft; returns validation `issues` |
| DELETE | `/frameworks/draft` | *write.* Discard the draft |
| POST | `/frameworks/draft/publish` | *write.* Publish the draft |
| POST | `/staff/login` | Sign in (sets the session cookie) |
| POST | `/staff/logout` | *write.* Sign out |
| POST | `/staff/password` | *write.* Change your own password |
| POST | `/staff/users` | *write.* Add a staff account |
| POST | `/staff/users/{id}/disable` | *write.* Disable or re-enable an account |
| POST | `/staff/users/{id}/reset-password` | *write.* Set a temporary password |
| POST | `/evaluations` | *write.* Re-run the evaluation for a device |
| GET | `/evaluations/{id}` | A stored evaluation |
| PATCH | `/evidence/{id}` | *write.* Change evidence status; the device is re-graded |
| POST | `/certificates` | *write.* Issue a certificate for a device's current evaluation |
| GET | `/certificates/{code}/verify` | Public verification, with certificate history |
| POST | `/certificates/{code}/revoke` | *write.* Revoke a certificate |
| POST | `/compare` | Compare 2–4 devices |
| POST | `/recommendations` | Decision engine: ranked shortlist for a profile (sample rules) |
| POST | `/procurement/analyze` | Budget fit and cost of ownership for a purchase; stored for reporting |
| GET | `/reports/{kind}` | PDF: `evaluation?slug=`, `comparison?slugs=a,b,c`, `procurement?id=`, `certificate?code=` |
| POST | `/demo/reset` | *write.* Restore the seed data; only when `ALLOW_DEMO_RESET=1` |

### GET /health

```json
{ "data": { "ok": true, "dbMode": "pglite-memory",
  "framework": { "code": "NSF", "version": "1.0", "checksum": "dc3c4198…cc5814" } } }
```

`dbMode` is `postgres`, `pglite-file` or `pglite-memory`.

### GET /devices

Query (all optional): `category` (`ai_laptop`, `ai_workstation`, `ai_desktop`, `ai_2in1`), `grade` (`platinum` … `basic`), `q` (text match on name, vendor, processor).

```json
GET /api/v1/devices?grade=gold
{ "data": [ {
  "slug": "lenovo-thinkpad-p14s-gen6-amd", "name": "Lenovo ThinkPad P14s Gen 6 AMD", "vendor": "Lenovo",
  "category": "ai_workstation", "priceUsd": 1579, "soc": "AMD Ryzen AI 9 HX PRO 370", "npuTops": 50, "ramGb": 64,
  "score": 87.5, "scoreBand": "gold", "awardedGrade": "gold", "certificateCode": null, "heldBack": null } ] }
```

`heldBack` is set when the score reached a grade whose gates did not all pass: the highest such grade and the labels of its failing gates, e.g. `{ "grade": "gold", "gates": ["Evidence verified by manufacturer or lab"] }`.

### GET /devices/{slug}

Returns the summary fields above, plus:
- `model`, `os`, `config` and `releaseYear`
- the price, with `priceDate`, `priceSourceUrl` and `priceNote`
- `spec`: every specification value, with `sourceUrls` and `confidence`
- `summary`: the device's descriptive summary, or `null`
- `evidence[]`
- `evaluation`: the full trace, described below
- `certificate`: the active certificate, or `null`

The `evaluation` object contains:

| Field | Contents |
|---|---|
| `total`, `scoreBand`, `awardedGrade`, `certifiable` | The headline result |
| `dimensions[]` | Each dimension's `score`, `weight` and `contribution`, plus `criteria[]` (each with `rawValue`, `score`, `weight`, `status`) |
| `checks[]` | Every grade with `inRange`, its `gates[]` and `eligible` |
| `heldBackBy[]` | Grades above the awarded one that the score reached, with their failing gates |
| `nextGrade` | The next grade up, with `pointsNeeded` and `failingGates` |
| `dataGaps[]` | Criteria with missing data |
| Identity fields | `frameworkCode`, `frameworkVersion`, `frameworkChecksum`, `inputHash` |

### Catalogue (devices) — *write*

Bodies for `POST /devices` and `PATCH /devices/{slug}` share one shape: `vendor` (`{ id }` of an existing vendor, or `{ name, website?, country? }` to add one), `name`, `model`, `category`, `releaseYear`, `os`, `config?`, `priceUsd`, `priceDate` (`YYYY-MM`), `priceSourceUrl?`, `priceNote?`, `summary?` and `spec` (every specification value, with at least one source URL and a confidence). `POST` also takes `slug`, which is set once and never changes: a `slug` in a `PATCH` body is a 400. Links must be `http` or `https`.

- `POST /devices` returns `{ slug, evaluation }`; the new device is evaluated under the active framework in the same transaction.
- `PATCH /devices/{slug}` returns `{ scoredChange, before, after }`. `scoredChange` is true when a scored field or the category changed; the device is then re-evaluated in the same transaction, and `before` and `after` are each `{ score, grade }` (`before` is `null` if the device had no evaluation). When nothing scored changed, `before` and `after` are `null` and no evaluation runs.
- `POST /devices/{slug}/archive` takes `{ "archived": true | false }` and returns `{ slug, archived }`. Devices are archived, never deleted: an archived device leaves the catalogue, compare, decide and procure, but keeps its evaluations, and its certificates stay verifiable until they expire or are revoked.
- `POST /devices/{slug}/evidence` takes `{ type, title?, issuer?, url?, sha256?, notes? }` and returns `{ evidence, reevaluation }`.

### Criteria drafts — *write*

There is at most one draft. Published and retired versions are read-only.

- `POST /frameworks/draft` copies the active definition into a draft with the next version label and returns `{ id, definition }`. A second draft, including one started at the same moment, is refused with `409 draft_exists`.
- `PUT /frameworks/draft` takes `{ "definition": <FrameworkDefinition> }` and returns `{ issues }`. A draft with issues can be saved but not previewed or published. `sample` is forced to `true` on every save.
- `DELETE /frameworks/draft` discards the draft and returns `{ "discarded": true }`.
- `POST /frameworks/draft/publish` takes `{ "confirmVersion": "<draft version label>" }`, which must match. In one transaction the draft becomes active, the old active version becomes retired and every non-archived device is re-evaluated. It returns `{ version, reevaluated, counts }`. Publishing never supersedes a certificate: each stays valid until it expires, under the version it was issued under.

### Staff accounts — *write*

- `POST /staff/users` takes `{ username, displayName, temporaryPassword }` and returns the new account, which must change its password at first sign-in.
- `POST /staff/users/{id}/reset-password` takes `{ temporaryPassword }`, ends that account's sessions, requires a change at next sign-in and returns `{ "reset": true }`.
- `POST /staff/users/{id}/disable` takes `{ "disabled": boolean }` and returns `{ "disabled": boolean }`. You cannot disable your own account or the last enabled one (`400`), even when two people disable each other at the same moment.
- `POST /staff/password` takes `{ current, next }`, ends other sessions and sets a fresh cookie.

### POST /evaluations — *write*

Body `{ "slug": "dell-latitude-7455" }`. Returns `{ evaluation, previousGrade, gradeChanged, supersededCertificates }`. `gradeChanged` compares the new grade with the previous evaluation's. `supersededCertificates` lists the codes of certificates this run superseded: each active certificate is re-judged under its own framework version, so it can differ from `gradeChanged` after a publish.

### PATCH /evidence/{id} — *write*

Body: `{ "status": "submitted" | "pending" | "verified" | "rejected", "verifiedBy"?: "manufacturer" | "lab" | "name_standard" }`. A `verifiedBy` value is required when `status` is `verified`. The device is re-evaluated immediately. Each active certificate is checked against its own framework version's criteria; it becomes `superseded` only if its grade under that version would now differ.

```json
PATCH /api/v1/evidence/cbce9146-…   { "status": "verified", "verifiedBy": "lab" }
{ "data": {
  "evidence": { "id": "cbce9146-…", "status": "verified", "verifiedBy": "lab", "level": "lab", … },
  "reevaluation": { "previousGrade": "silver", "gradeChanged": true, "supersededCertificates": [],
    "evaluation": { "total": 84.2, "scoreBand": "gold", "awardedGrade": "gold", … } } } }
```

### POST /certificates — *write*

Body `{ "slug": "hp-elitebook-x-g1a-14", "replace"?: "<code>" }`. Issues a certificate for the current evaluation and supersedes any active one. If the active certificate belongs to an older framework version and has not expired, the request returns `409 confirm_replace` until `replace` names that certificate's code. An expired one is replaced without asking. Every certificate remains a specimen (`specimen: true`).

```json
{ "data": { "code": "NS-2026-1204-D60C", "grade": "gold", "score": 84.2, "issuedAt": "2026-12-04",
  "expiresAt": "2028-12-04", "status": "active", "fingerprint": "dc1d4873…eb91539",
  "payload": { "code": "NS-2026-1204-D60C", "deviceSlug": "hp-elitebook-x-g1a-14", "deviceName": "…",
    "frameworkCode": "NSF", "frameworkVersion": "1.0", "frameworkChecksum": "…", "inputHash": "…",
    "score": 84.2, "grade": "gold", "issuedAt": "2026-12-04", "expiresAt": "2028-12-04", "specimen": true } } }
```

A Basic device returns `409`:

```json
{ "error": { "code": "not_certifiable", "message": "Apple Mac mini (M4, 2024) is graded Basic. A certificate needs at least Standard." } }
```

### GET /certificates/{code}/verify

The code is matched case-insensitively and trimmed. Returns `{ state, certificate, device, history[] }`. `state` is one of:

| State | Meaning |
|---|---|
| `valid` | Certificate is active, unexpired and intact |
| `expired` | Past its expiry date |
| `revoked` | Withdrawn |
| `superseded` | Replaced by a newer certificate or a grade change |
| `tampered` | Stored payload no longer matches its fingerprint, or a stored column disagrees with the payload |
| `not_found` | No certificate with this code |

An unknown code returns `200 { "data": { "state": "not_found", "certificate": null, "device": null, "history": [] } }`.

### POST /certificates/{code}/revoke — *write*

Body `{ "reason": "…" }` (1–300 characters). Returns the certificate with `status: "revoked"`.

### POST /compare

Body `{ "slugs": [2–4 distinct slugs], "baselineSlug"?: slug }`. Returns `{ devices[], baselineIndex, rows[] }`. Each row has `group`, `key`, `label`, `unit`, `better` (`higher`, `lower` or `none`), `values[]`, `best[]` (indices, ties included), `deltas[]` (against the baseline) and `allEqual`.

### POST /recommendations

```json
{ "orgType": "government", "fleetSize": 2000, "workloads": ["secure_operations"],
  "requirements": { "categories": ["ai_laptop", "ai_2in1"] }, "minGrade": "silver" }
```

`workloads` take any of `productivity_ai`, `local_llm`, `data_science`, `creative`, `field_mobile` and `secure_operations`. `requirements` accepts `os[]`, `categories[]`, `copilotPlus`, `minRamGb`, `maxWeightKg` and `minNpuTops`. Two more filters are optional: `maxUnitPriceUsd` and `minGrade`.

```json
{ "data": {
  "weights": { "hardware": 13, "ai": 17, "security": 39, "manageability": 22, "usability": 9 },
  "ranked": [ { "slug": "lenovo-thinkpad-t14s-gen6-snapdragon", "rank": 1, "fit": 83.9, "value": 100, "final": 87.1,
      "reasons": ["Business usability 82.7, 14.4 above the shortlist average", "Security 100.0, 10.0 above the shortlist average"],
      "tradeoffs": ["Manageability 70.0, 10.4 below the shortlist average", "1 spec value not stated by the manufacturer"] }, … ],
  "excluded": [ { "slug": "lenovo-thinkpad-p14s-gen6-amd", "reasons": ["AI workstation is not an allowed form factor"] }, … ],
  "rulesApplied": [
    "Government weight profile: Hardware performance 15%, AI capability 20%, Security 35%, Manageability 20%, Business usability 10%",
    "Secure operations workload: Security +10, Manageability +5",
    "Final weights: Hardware performance 13%, AI capability 17%, Security 39%, Manageability 22%, Business usability 9%",
    "Hard requirements excluded 8 of 17 devices",
    "Rank = 80% fit + 20% value for money" ],
  "sample": true, "id": "…", "devices": { "<slug>": { "name", "vendor", "priceUsd", "grade", "score" } } } }
```

### POST /procurement/analyze

| Field | Required | Rules |
|---|---|---|
| `title`, `organization` | yes | 1–200 characters |
| `orgType` | yes | government, enterprise, education or healthcare |
| `quantity` | yes | Integer, 1–100,000 |
| `budgetUsd` | yes | Integer, 1 to 2,147,483,647 |
| `horizonYears` | yes | Integer, 1–6 |
| `minGrade` | no | platinum … basic |
| `requirements` | no | Same shape as for `/recommendations` |
| `extendedWarranty` | no | Defaults to `true` |
| `assumptions` | no | Overrides for `energyPriceUsdPerKwh`, `usageHoursPerYear` or `extendedWarrantyPctPerYear` |

```json
{ "data": { "id": "…", "bestValueSlug": "asus-expertbook-p5-p5405csa", "withinBudgetCount": 3,
  "lines": [ { "slug": "asus-expertbook-p5-p5405csa", "grade": "silver", "score": 78.4, "certifiable": true,
    "unitPriceUsd": 1400, "acquisitionUsd": 350000, "warrantyUsd": 28000, "managementUsd": 160000, "energyUsd": 3060,
    "tcoUsd": 541060, "tcoPerDeviceYearUsd": 541, "withinBudget": true, "budgetDeltaUsd": 122000,
    "affordableUnits": 330, "valueIndex": 100 }, … ],
  "excluded": [ … ], "assumptions": { "version": "2026.1", … } } }
```

### GET /reports/{kind}

Returns `application/pdf` with `content-disposition: attachment; filename="name-standard-<kind>-…pdf"`. Each generated report is logged in `report_log` with the SHA-256 of its bytes.

| Kind | Query | Contents |
|---|---|---|
| `evaluation` | `slug` | Score and awarded grade, held-back reasons, dimension table, next-grade requirements, evidence, full criteria trace, provenance |
| `comparison` | `slugs=a,b[,c,d]` | Aligned rows with best values marked and differences from the baseline |
| `procurement` | `id` from `/procurement/analyze` | Inputs, best value, ranked cost lines, ineligible devices, the full assumptions set |
| `certificate` | `code` | Certificate with grade mark, fingerprint, QR code to `/verify/{code}`, specimen notice, status stamp if not valid |

### POST /demo/reset — *write*

Truncates the catalogue tables and reloads the seed. Staff accounts and sessions are never touched. Returns `{ "data": { "reset": true } }`, or `403 demo_reset_disabled` unless `ALLOW_DEMO_RESET=1`.
