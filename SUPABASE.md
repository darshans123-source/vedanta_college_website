# Supabase setup — Vedantha College Digital Academic Management Platform

**Status: configuration step for later.** No Supabase project is connected
yet, and no project URL or API keys exist in this codebase. The live preview
runs fully on the platform's built-in storage (server actions + its own
database + blob file storage). Follow the steps below when Darshan connects
the Supabase project (free tier) and the GitHub repo.

## 1. Create the project
1. Create a new project at supabase.com (free tier).
2. Open **SQL Editor** and run `supabase/schema.sql` from this repository.
   It creates the tables (profiles, departments, courses, subjects,
   materials, marks, announcements, events, activities, enquiries,
   settings), the Storage buckets `materials` and `event-photos`, the
   default settings (assessment **80 external + 20 internal**, configurable;
   `drive_link` left empty), and Row Level Security policies scoped by role.
3. In **Authentication**, enable Email sign-in. User accounts created there
   map 1:1 to `public.profiles` rows, which carry the role
   (`admin` / `staff` / `student` / `alumni`).

## 2. Environment variables (never commit real values)
Set these in the deployment environment / `.env.local` — never hardcode a
project URL or key in source:

```bash
# Client (public, protected by Row Level Security)
VITE_SUPABASE_URL="https://<your-project-ref>.supabase.co"
VITE_SUPABASE_ANON_KEY="<anon public key>"

# Server only — bypasses RLS; keep out of the client bundle entirely
SUPABASE_SERVICE_ROLE_KEY="<service role key>"
```

`client/src/supabase.ts` is the single, clearly marked place that reads
these variables. It exports `supabaseConfigured`, which stays `false` until
both client variables are present.

## 3. Switching the app over
When the variables are set and the schema has run:
1. Point the data layer at Supabase: replace the built-in action handlers'
   storage calls with Supabase queries (Postgres tables above), Supabase
   Auth for sign-in/registration/sessions, and Storage buckets for material
   files and event photos. The table/column names in `schema.sql` mirror
   the built-in model one-to-one, so the UI does not change.
2. Create the first admin: sign up once, then set that profile's `role` to
   `admin` in the Table Editor.
3. Add the study-materials Google Drive folder link from the admin
   dashboard (Settings → Drive link) or by setting `settings.drive_link`.

## Data model summary
- **profiles** — one row per Supabase Auth user; role + student/staff/alumni details.
- **departments / courses / subjects** — academic structure; courses are PU or Degree, subjects are semester-wise.
- **materials** — notes, question papers, resources, lab material; file in the `materials` bucket or an external link.
- **marks** — per student + subject; internal (default /20) and external (default /80), maxima configurable in `settings`.
- **announcements / events / activities** — notice board, events with photos, sports & NSS records.
- **enquiries** — public contact-form messages for the admin.
- **settings** — About/Vision/Mission text, assessment structure, Drive link.
