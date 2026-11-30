# Vedantha College platform — standalone repo (NOT a Muse web artifact)

This repository is the standalone, Vercel-deployable version of the
Vedantha College Digital Academic Management Platform. It was converted
from the Muse web-artifact (space-sdk) version on 2026-11-30 because the
artifact's `@hatch/space-sdk` file dependency cannot install on Vercel.

Layout:

- `client/` — React 19 + TypeScript + Tailwind 4 public site and portals.
  Built with Bun (`bun run build:client`) into `client/dist/`. No
  space-sdk: the client calls the REST backend through `client/src/api.ts`.
- `backend/` — Express + TypeScript REST backend (Drizzle ORM). All
  endpoints are listed in `backend/src/server.ts`; all business logic in
  `backend/src/services.ts`; validation schemas in `backend/src/schemas.ts`.
  Database (first match wins): Google Sheets when
  `GOOGLE_SERVICE_ACCOUNT_JSON` is set — the database on Vercel, see
  `backend/SHEETS_SETUP.md` (`backend/src/sheets-client.ts`,
  `sheets-map.ts`, `sheets-db.ts`; the Sheets handle speaks the same
  drizzle query-builder API, so `services.ts` runs unchanged); else
  Supabase Postgres when `DATABASE_URL` is set; else a local SQLite
  file (`data/vedantha.db`) for development. On Vercel with neither
  Sheets nor Postgres configured, requests answer a readable 503
  (`DatabaseNotConfiguredError`) instead of crashing — never re-add a
  top-level throw or an unconditional SQLite file on Vercel.
- `api/index.ts` — Vercel serverless entry point for the backend.
- `vercel.json` — builds the client, serves it statically, rewrites
  `/api/*` to the serverless function.
- `supabase/schema.sql` — the ORIGINAL Supabase Auth model (profiles with
  uuid ids). The standalone backend does NOT use it; it uses its own
  tables in `backend/migrations/0001_pg.sql` (token-based auth, integer
  ids). Kept for reference only.

Do not edit anything under `~/workspace/ts-spaces/` from here — that is
the live preview artifact and its `app.db`; this repo is a separate copy.

See `README.md` for setup and deploy steps.
