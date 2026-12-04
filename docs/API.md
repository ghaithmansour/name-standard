# API reference — `/api/v1`

JSON over HTTPS. All keys are camelCase; money is whole US dollars; dates are `YYYY-MM-DD`. The responses below were captured from the running application with the seed data.

## Conventions

**Success:** `200 { "data": … }`. PDF endpoints return the file itself.

**Error:** `{ "error": { "code", "message", "details"? } }`

| HTTP | `code` | When |
|---|---|---|
| 400 | `invalid_request` | Body or query failed validation, malformed JSON, invalid comparison (fewer than 2, more than 4, duplicates or an unknown device), or out-of-range procurement values |
| 401 | `passcode_required` | `DEMO_PASSCODE` is set and a write request lacks a matching `x-demo-passcode` header |
| 404 | `not_found` | Unknown device, evaluation, evidence, certificate, procurement analysis or report kind |
| 409 | `not_certifiable` | Certificate requested for a device graded Basic |
| 500 | `internal` | Unexpected server error (details are logged, not returned) |

Validation errors list each problem in `details`:

```json
{ "error": { "code": "invalid_request", "message": "slugs: Choose at least 2 devices to compare.",
  "details": [{ "path": "slugs", "message": "Choose at least 2 devices to compare." }] } }
```

**Write protection:** endpoints marked *write* require the header `x-demo-passcode: <DEMO_PASSCODE>` when that environment variable is set.

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Liveness, database mode and active framework |
| GET | `/devices` | Device catalogue with current score and grade |
| GET | `/devices/{slug}` | Device detail: specs, evidence, evaluation trace, certificate |
| GET | `/devices/{slug}/evidence` | Evidence items for a device |
| GET | `/frameworks/active` | Active framework, including its full definition and checksum |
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
| POST | `/demo/reset` | *write.* Restore the seed data |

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

### POST /evaluations — *write*

Body `{ "slug": "dell-latitude-7455" }`. Returns `{ evaluation, previousGrade, gradeChanged }`.

### PATCH /evidence/{id} — *write*

Body: `{ "status": "submitted" | "pending" | "verified" | "rejected", "verifiedBy"?: "manufacturer" | "lab" | "name_standard" }`. A `verifiedBy` value is required when `status` is `verified`. The device is re-evaluated immediately. If its grade changes, any active certificate becomes `superseded`.

```json
PATCH /api/v1/evidence/cbce9146-…   { "status": "verified", "verifiedBy": "lab" }
{ "data": {
  "evidence": { "id": "cbce9146-…", "status": "verified", "verifiedBy": "lab", "level": "lab", … },
  "reevaluation": { "previousGrade": "silver", "gradeChanged": true,
    "evaluation": { "total": 84.2, "scoreBand": "gold", "awardedGrade": "gold", … } } } }
```

### POST /certificates — *write*

Body `{ "slug": "hp-elitebook-x-g1a-14" }`. Issues a certificate for the current evaluation and supersedes any active one.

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

Truncates all tables and reloads the seed. Returns `{ "data": { "reset": true } }`.
