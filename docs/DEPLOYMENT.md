# Deployment and operation

**Live:** https://name-standard.vercel.app (Vercel functions in Seoul, `icn1`; Supabase Postgres in `ap-northeast-2`). Health: https://name-standard.vercel.app/api/v1/health

## Environments

| Environment | Database | How |
|---|---|---|
| Local development | Embedded PGlite in `./.data/pglite` | `npm install && npm run dev`; it migrates and seeds itself on first request |
| Tests | In-memory PGlite per suite | `npm test` |
| Production | Supabase Postgres | Vercel + `DATABASE_URL` |
| Preview without a database | In-memory PGlite on Vercel | Leave `DATABASE_URL` unset; data resets on every cold start, and each server instance has its own copy, so a certificate issued on one instance may not verify on another (look only) |

## Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | Production | Postgres connection string. For Supabase, use the **Transaction pooler** string (port 6543); the client sets `prepare: false` and `max_pipeline: 1` for the pooler (see Troubleshooting). |
| `PGLITE_DIR` | No | Embedded database folder (default `./.data/pglite`); `memory` gives an in-memory database |
| `DEMO_PASSCODE` | Recommended for shared links | When set, write actions require this passcode (header `x-demo-passcode`) |
| `PUBLIC_BASE_URL` | No | Base URL encoded in certificate QR codes, e.g. `https://name-standard.vercel.app`. On Vercel it defaults to the project's production domain (`VERCEL_PROJECT_PRODUCTION_URL`); set it only for a custom domain. Never set it to a per-deployment `*-<hash>.vercel.app` address: those are frozen builds behind Vercel login, so scans would open an old version or a login page. A bare host gets `https://` added. |

Locally, put these in `.env.local`; it is git-ignored. The CLI scripts read `.env.local`, then `.env`.

## Supabase

1. Create a project, picking the region closest to users. Save the database password.
2. In **Connect → Transaction pooler**, copy the connection string, fill in the password, and set it as `DATABASE_URL` in `.env.local`.
3. Create the schema and load the demo data from your machine:
   ```bash
   npm run db:migrate
   npm run db:seed
   ```
4. Check: `npm run dev`, then open `http://localhost:3000/api/v1/health`. `dbMode` should be `postgres`.

Production never migrates automatically. Migrations are applied explicitly, so concurrent serverless cold starts never race on schema changes. After a schema change, run `npm run db:generate`, commit the new file in `drizzle/`, then run `npm run db:migrate` against production.

## Vercel

1. Push the repository to GitHub, then in Vercel choose **Add New → Project** and import it. The defaults are correct: framework Next.js, build command `next build`.
2. Under **Settings → Environment Variables**, set `DATABASE_URL` (the pooler string) and, for shared demos, `DEMO_PASSCODE`. Set `PUBLIC_BASE_URL` only when serving from a custom domain.
3. Deploy. Check `https://<your-app>/api/v1/health`: it should report `dbMode: postgres` and framework `NSF 1.0`. Use the production domain (`<project>.vercel.app`): per-deployment URLs are behind Vercel Authentication by default.

Notes:
- `next.config.ts` keeps PGlite and React-PDF as external server packages, and ships `drizzle/` (migrations), `assets/fonts/` (PDF fonts) and `assets/brand/` (the logo) with the server functions.
- `vercel.json` pins functions to `icn1` (Seoul), next to the Supabase region. If the database moves, change the region with it: a page makes several round-trips, and each one crosses the distance.

## Running a demo

- **Reset before each demo:** `POST /api/v1/demo/reset` (with the passcode, if set), or locally `npm run db:seed -- --reset`. Every demo then starts from the same state; in particular, the HP EliteBook X G1a is back at Silver with its benchmark pending.
- **Share safely:** set `DEMO_PASSCODE` so visitors can browse, compare and download reports but cannot change data.
- **Verify by phone:** certificate PDFs carry a QR code to `<site>/verify/<code>`, using the Vercel production domain unless `PUBLIC_BASE_URL` says otherwise.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `prepared statement "…" already exists` | Using the pooler with prepared statements. Use the Transaction pooler URL; the client already sets `prepare: false`. |
| Pages show their frame but the data never arrives; the database lists sessions `active` with wait event `ClientRead` | The transaction pooler stalls on pipelined queries, which the driver sends when a page runs more queries at once than it has connections. The client sets `max_pipeline: 1`; keep it. Stuck sessions clear after the statement timeout (2 minutes). |
| Health shows `pglite-memory` on Vercel | `DATABASE_URL` is not set for that environment (Production, Preview or Development). |
| Empty catalogue on Supabase | Migrations ran but the seed did not: `npm run db:seed`. |
| PDFs fail with a font error | `assets/fonts/` missing from the deployment; check `outputFileTracingIncludes` in `next.config.ts`. |
| Tests fail with "Vitest failed to find the current suite" on Windows | Run `npm test`, not `npx vitest`. The wrapper fixes the drive-letter case. |
