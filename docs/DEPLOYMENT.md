# Deployment and operation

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
| `DATABASE_URL` | Production | Postgres connection string. For Supabase, use the **Transaction pooler** string (port 6543); the client sets `prepare: false` for the pooler. |
| `PGLITE_DIR` | No | Embedded database folder (default `./.data/pglite`); `memory` gives an in-memory database |
| `DEMO_PASSCODE` | Recommended for shared links | When set, write actions require this passcode (header `x-demo-passcode`) |
| `PUBLIC_BASE_URL` | Production | Base URL encoded in certificate QR codes, e.g. `https://name-standard.vercel.app` |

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
2. Under **Settings → Environment Variables**, set `DATABASE_URL` (the pooler string), `PUBLIC_BASE_URL` (the production URL) and, for shared demos, `DEMO_PASSCODE`.
3. Deploy. Check `https://<your-app>/api/v1/health`: it should report `dbMode: postgres` and framework `NSF 1.0`.

Notes:
- `next.config.ts` keeps PGlite and React-PDF as external server packages, and ships `drizzle/` (migrations) and `assets/fonts/` (PDF fonts) with the server functions.
- The function region should be near the Supabase region, to keep database round-trips short.

## Running a demo

- **Reset before each demo:** `POST /api/v1/demo/reset` (with the passcode, if set), or locally `npm run db:seed -- --reset`. Every demo then starts from the same state; in particular, the HP EliteBook X G1a is back at Silver with its benchmark pending.
- **Share safely:** set `DEMO_PASSCODE` so visitors can browse, compare and download reports but cannot change data.
- **Verify by phone:** certificate PDFs carry a QR code to `PUBLIC_BASE_URL/verify/<code>`. This only works once `PUBLIC_BASE_URL` points at the deployed site.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `prepared statement "…" already exists` | Using the pooler with prepared statements. Use the Transaction pooler URL; the client already sets `prepare: false`. |
| Health shows `pglite-memory` on Vercel | `DATABASE_URL` is not set for that environment (Production, Preview or Development). |
| Empty catalogue on Supabase | Migrations ran but the seed did not: `npm run db:seed`. |
| PDFs fail with a font error | `assets/fonts/` missing from the deployment; check `outputFileTracingIncludes` in `next.config.ts`. |
| Tests fail with "Vitest failed to find the current suite" on Windows | Run `npm test`, not `npx vitest`. The wrapper fixes the drive-letter case. |
