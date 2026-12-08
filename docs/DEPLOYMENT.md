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
| `ADMIN_USERNAME` | First deploy | Username of the first staff account. Used only while no staff account exists. 3–40 characters: letters, digits, dot, dash or underscore (no `@`, so not an email address); compared in lower case. An invalid value is reported in the server log at the first sign-in attempt |
| `ADMIN_INITIAL_PASSWORD` | First deploy | Its starting password (12 or more characters). The account must change it at first sign-in |
| `ALLOW_DEMO_RESET` | No | `1` shows Reset demo data in admin and allows `POST /api/v1/demo/reset`. Keep it unset in production |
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
2. Run `npm run db:migrate` against Supabase from your machine **before deploying**. Migration 0002 adds the staff tables the new code reads.
3. Under **Settings → Environment Variables**, set `DATABASE_URL` (the pooler string), `ADMIN_USERNAME` and `ADMIN_INITIAL_PASSWORD`. Leave `ALLOW_DEMO_RESET` unset. Set `PUBLIC_BASE_URL` only when serving from a custom domain.
4. Deploy. Check `https://<your-app>/api/v1/health`: it should report `dbMode: postgres` and framework `NSF 1.0`. Use the production domain (`<project>.vercel.app`): per-deployment URLs are behind Vercel Authentication by default.
5. Open `/admin` and sign in with `ADMIN_USERNAME` and `ADMIN_INITIAL_PASSWORD`. You are asked to set a new password (12 or more characters) straight away. Then add colleagues under Staff. Once the first account exists, the two variables are ignored and can be removed.

Notes:
- `next.config.ts` keeps PGlite and React-PDF as external server packages, and ships `drizzle/` (migrations), `assets/fonts/` (PDF fonts) and `assets/brand/` (the logo) with the server functions.
- `vercel.json` pins functions to `icn1` (Seoul), next to the Supabase region. If the database moves, change the region with it: a page makes several round-trips, and each one crosses the distance.

## Running a demo

- **Reset before each demo:** on a server started with `ALLOW_DEMO_RESET=1`, use Reset demo data in admin (or `POST /api/v1/demo/reset` with a staff session), or locally `npm run db:seed -- --reset`. Staff accounts are kept. Every demo then starts from the same state; in particular, the HP EliteBook X G1a is back at Silver with its benchmark pending.
- **Share safely:** the public site is read-only: visitors can browse, compare, decide, procure, download reports and verify certificates, but every change needs a staff sign-in. Keep `ALLOW_DEMO_RESET` unset on any server holding real data, since a reset replaces the whole catalogue.
- **Verify by phone:** certificate PDFs carry a QR code to `<site>/verify/<code>`, using the Vercel production domain unless `PUBLIC_BASE_URL` says otherwise.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `prepared statement "…" already exists` | Using the pooler with prepared statements. Use the Transaction pooler URL; the client already sets `prepare: false`. |
| Pages show their frame but the data never arrives; the database lists sessions `active` with wait event `ClientRead` | The transaction pooler stalls on pipelined queries, which the driver sends when a page runs more queries at once than it has connections. The client sets `max_pipeline: 1`; keep it. Stuck sessions clear after the statement timeout (2 minutes). |
| Health shows `pglite-memory` on Vercel | `DATABASE_URL` is not set for that environment (Production, Preview or Development). |
| `/admin` says no staff account exists | `ADMIN_USERNAME` and `ADMIN_INITIAL_PASSWORD` are not set for this environment. Set them, redeploy, and sign in. |
| The first sign-in keeps failing with "Username or password is not right…"; the server log says `ADMIN_USERNAME is not a valid username` | The value breaks the username rule (3–40 characters: letters, digits, dot, dash or underscore; an email address is refused). Change `ADMIN_USERNAME`, redeploy, and sign in with the new value. |
| `/admin` or sign-in fails with a server error; the server log says `relation "staff_users" does not exist` | Migration 0002 has not run against this database. Run `npm run db:migrate`, then sign in again. |
| Locked out of admin | Five wrong passwords lock a username for 15 minutes. Wait, or ask a colleague to reset your password under Staff. |
| Empty catalogue on Supabase | Migrations ran but the seed did not: `npm run db:seed`. |
| PDFs fail with a font error | `assets/fonts/` missing from the deployment; check `outputFileTracingIncludes` in `next.config.ts`. |
| Tests fail with "Vitest failed to find the current suite" on Windows | Run `npm test`, not `npx vitest`. The wrapper fixes the drive-letter case. |
