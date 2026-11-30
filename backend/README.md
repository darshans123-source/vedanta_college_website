# Vedantha College platform — backend

Express + TypeScript REST backend for the Vedantha College Digital
Academic Management Platform. All endpoints mirror the original server
actions (same names, same validation, same token-based auth and role
rules); only the transport changed — REST instead of the space-sdk RPC.

## Layout

- `src/server.ts` — Express app + route table (every endpoint listed there)
- `src/services.ts` — all business logic (auth, public site, dashboards, admin)
- `src/schemas.ts` — Zod request/response schemas (single source of truth;
  also what the client's `fields.ts` reads for form attributes)
- `src/db.ts` — database handle + automatic migrations
- `src/schema-sqlite.ts` / `src/schema-pg.ts` — Drizzle schemas (identical
  tables/columns, one per dialect)
- `src/auth.ts` — PBKDF2 password hashing, token sessions, role checks
- `src/storage.ts` — file storage (local disk, or Supabase Storage)
- `src/index.ts` — local entry point (`bun run dev`)
- `src/arm-reset.ts` — one-time admin-reset arming CLI
- `migrations/` — `0001_sqlite.sql` (local dev) and `0001_pg.sql`
  (Supabase). Both are idempotent and run automatically on first start.

## Environment variables

No secrets or keys in code — everything comes from env vars.

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | On Vercel / production | Postgres connection string (Supabase: Project Settings → Database → Connection string, URI mode; use the pooler host on port 6543). When unset, a local SQLite file is used instead. |
| `PGSSL` | No | Set to `true` to force TLS to Postgres. Auto-enabled when `DATABASE_URL` contains `supabase.co`. |
| `SQLITE_PATH` | No | Local SQLite file path. Default `./data/vedantha.db`. |
| `DB_AUTO_MIGRATE` | No | Set to `0` to skip automatic table creation on start. |
| `UPLOADS_DIR` | No | Local file-upload directory. Default `./uploads`. |
| `SUPABASE_URL` | For durable uploads | Supabase project URL (enables Supabase Storage). |
| `SUPABASE_SERVICE_ROLE_KEY` | For durable uploads | Service-role key — server-side only, never in the client. |
| `SUPABASE_STORAGE_BUCKET` | No | Storage bucket name. Default `files`. Create it as a **public** bucket in the Supabase dashboard. |
| `PORT` | No | Local listen port. Default `3001`. |

Without `DATABASE_URL` the backend uses SQLite, and without the Supabase
Storage vars it stores uploads on local disk. On Vercel both must be set:
the serverless filesystem is ephemeral, so a local SQLite file or local
uploads would not survive between requests.

## Local development

```bash
bun install
bun run dev        # builds the client once, then serves API + site on :3001
```

Open http://localhost:3001. The first visit seeds the departments,
courses and site content automatically; the first admin account is
created from the sign-in screen ("Set up the admin account").

## One-time admin reset

If the admin account exists but its password is lost, arm a one-time
reset from the machine that holds the database:

```bash
bun run arm-reset <reset-code>   # at least 8 characters; keep it private
```

Then use the code once on the sign-in screen ("Reset admin access").
It is consumed on use and can never be reused. It refuses to arm if a
reset was already used.

## Endpoints

See the route table at the top of `src/server.ts`. Auth uses a session
token: the client sends it as `Authorization: Bearer <token>` (the
original actions took it in the request body; the server still accepts a
`token` body field too). Errors are always `{ "error": "<message>" }`.

## Smoke tests (local)

With the server running on :3001:

```bash
# Health + public site (also seeds departments/courses on first run)
curl -s localhost:3001/api/health
curl -s -X POST localhost:3001/api/admin/seed
curl -s localhost:3001/api/site | head -c 400

# First admin setup, then sign in
curl -s -X POST localhost:3001/api/auth/setup-admin \
  -H 'Content-Type: application/json' \
  -d '{"name":"Admin","email":"admin@example.com","password":"change-me-123"}'
curl -s -X POST localhost:3001/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@example.com","password":"change-me-123"}'
# Use the returned token for admin calls, e.g.:
curl -s localhost:3001/api/admin/overview -H 'Authorization: Bearer <token>' | head -c 400
```

## Notes

- Passwords are PBKDF2-SHA256 hashes (`salt:hash`), the same format the
  original platform used, so accounts migrated from the preview database
  keep working.
- `supabase/schema.sql` at the repo root is NOT used by this backend — it
  models the platform on Supabase Auth (uuid profiles). This backend
  keeps its own token auth and uses `migrations/0001_pg.sql` instead.
