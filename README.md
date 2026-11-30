# Vedantha College — Digital Academic Management Platform

Premium public website + academic management platform for Vedantha College,
Raichur: separate public pages (Home, About with Vision/Mission and About
Alumni, Programmes, Departments, Faculty & Staff, Events, Sports, NSS, Lab,
E-Learning, Contact) plus Student, Faculty/Staff and Admin portals with
role-based sign-in.

- Programmes: PU Science, PU Commerce, BCA, B.Com, BBA, BA
- Assessment: 80 + 20 (internal + external), configurable — subject to
  college confirmation
- UI: navy blue, white and subtle gold, responsive, 48px tap targets

## Stack (standalone — no Muse space-sdk)

- **Client:** React 19 + TypeScript + Tailwind 4, built with Bun
  (`client/` → `client/dist/`). Calls the backend through
  `client/src/api.ts`.
- **Backend:** Express + TypeScript REST API (`backend/`), Drizzle ORM.
  Every endpoint is listed in `backend/src/server.ts`.
- **Database:** Supabase Postgres when `DATABASE_URL` is set, otherwise a
  local SQLite file for development. Tables are created automatically on
  first start (`backend/migrations/`).
- **Files:** Supabase Storage when configured, otherwise local disk.
- **Hosting:** Vercel — static client + serverless API (`api/index.ts`,
  `vercel.json`).

See `backend/README.md` for the backend in detail.

## Run locally

```bash
bun install
bun run typecheck
bun run dev        # builds the client, serves API + site on http://localhost:3001
```

The first visit seeds departments, courses and site content. The first
admin account is created from the sign-in screen ("Set up the admin
account") — there are no default credentials anywhere.

## Deploy (Vercel)

1. **Create a free Supabase project** (https://supabase.com/dashboard →
   New project). No SQL to run by hand — the backend creates its tables
   automatically on first start. (Note: `supabase/schema.sql` in this repo
   is the older Supabase Auth model and is NOT used by this backend; the
   backend uses `backend/migrations/0001_pg.sql`.)
2. **Create a public Storage bucket** named `files` (Supabase dashboard →
   Storage → New bucket → public) so material/event uploads last.
3. **In Vercel, import this repo** as a new project (it is already
   connected as `vedantha-college-new`). No build settings to change —
   `vercel.json` sets the build command and output directory.
4. **Set these environment variables** in the Vercel project
   (Settings → Environment Variables). Never commit keys:
   - `DATABASE_URL` — Supabase Postgres connection string (Project
     Settings → Database → Connection string, URI mode, pooler host,
     port 6543). **Required** — without it the serverless backend has
     no database.
   - `SUPABASE_URL` — `https://<project-ref>.supabase.co`
   - `SUPABASE_SERVICE_ROLE_KEY` — service-role key (Project Settings →
     API). Server-side only.
   - `SUPABASE_STORAGE_BUCKET` — `files` (optional; this is the default)
5. **Redeploy.** The first visit seeds the platform; create the first
   admin from the sign-in screen.

Optional, only if the backend is hosted separately from the client:
`VITE_API_URL` — the backend's base URL (e.g.
`https://your-backend.onrender.com/api`). Leave unset when the client
and API are on the same Vercel project (default: same-origin `/api`).

## Notes

- No default credentials anywhere. The first admin account is created by
  one-time setup. The one-time admin reset can be armed locally with
  `bun run arm-reset <code>` (see `backend/README.md`); it is consumed
  on first use and can never be reused.
- Alumni has no separate page or portal — only an "About Alumni" section
  on the About page. Admin still manages alumni records.
- Photos in `client/src/assets/` (campus entrance, college logo, official
  classroom photos) are binary and are **not** in this push — upload them
  via the GitHub web UI. Without them the site still runs, but images will
  be missing.
- The preview database (`app.db`) is intentionally not committed, and
  data added in the preview does **not** carry over to Vercel/Supabase
  automatically.
- Study materials: Google Drive link slot for the shared folder lives in
  Admin → Settings — no link is set yet; add the college's Drive link
  there, do not invent one.
