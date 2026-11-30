# Google Sheets as the database — setup guide

On Vercel, the Vedantha College platform stores all its data in a Google
Sheet instead of a SQL database. The sheet is:

- **"Vedantha College - Academic Database"**
- https://docs.google.com/spreadsheets/d/1xOMxnJUyiKHugk_ph770liv6Tway9-hmg6sbfLFZE5A/edit

The platform talks to it through a Google Cloud **service account** — a
machine identity that can read and write the sheet. Nobody's personal
Google account is used, and the service-account key is a server-side
secret: it lives only in Vercel environment variables, never in code,
never in chat, never in the sheet itself.

## What the platform needs from Vercel

Two environment variables (Vercel → Project → Settings → Environment
Variables), then **Redeploy**:

| Variable | Value |
|---|---|
| `GOOGLE_SERVICE_ACCOUNT_JSON` | The whole service-account JSON key file, pasted as one value (see step 3). |
| `GOOGLE_SHEETS_SPREADSHEET_ID` | `1xOMxnJUyiKHugk_ph770liv6Tway9-hmg6sbfLFZE5A` (optional — this is the default if the variable is not set). |

Without `GOOGLE_SERVICE_ACCOUNT_JSON` the site still loads, but
`/api/health` reports `{ "ok": false, "db": "unconfigured" }` and every
data request answers a readable 503 ("The database is not configured
yet…") instead of crashing. That is how you know the env var is missing.

## Owner steps (one time, ~10 minutes)

### 1. Create a Google Cloud project and enable the Sheets API

1. Open https://console.cloud.google.com/ and sign in with the college
   Google account.
2. Create a new project (any name, e.g. "Vedantha College").
3. In the left menu go to **APIs & Services → Library**, search for
   **Google Sheets API**, open it and click **Enable**.

### 2. Create a service account

1. Go to **APIs & Services → Credentials → Create Credentials →
   Service account**.
2. Name it e.g. `vedantha-sheets` and click **Create and continue**.
3. On the "Grant this service account access to project" step, no role
   is needed — click **Continue**, then **Done**.

### 3. Create a JSON key and copy it

1. On the Credentials page, click the service account you just made.
2. Go to the **Keys** tab → **Add key → Create new key → JSON →
   Create**. A `.json` file downloads.
3. Open that file in a text editor, select **all** of its text and copy
   it.
4. In Vercel → Project → Settings → Environment Variables, add a
   variable named `GOOGLE_SERVICE_ACCOUNT_JSON` and paste the whole
   copied text as its value. Add it for **Production** (and Preview if
   you use preview deployments).

> Keep the downloaded JSON file somewhere safe (e.g. the college's
> password manager) and delete it from Downloads afterwards. Anyone
> holding it can edit the sheet. If it ever leaks, delete the key in
> Google Cloud (Credentials → Keys) and create a new one.

### 4. Share the sheet with the service account

1. In Google Cloud, open the service account's **Details** tab and copy
   its email address — it looks like
   `vedantha-sheets@<project-id>.iam.gserviceaccount.com`.
2. Open the spreadsheet (link at the top of this file) → **Share** →
   paste that email → set the role to **Editor** → **Send**.
   (Untick "Notify people" if you don't want an email sent to the bot.)

Without this step the platform gets a "permission denied" error from
Google — the service account can only touch sheets it has been shared
with.

### 5. Redeploy

In Vercel → **Deployments** → the latest deployment → **⋯ → Redeploy**.
Then open the site and check `https://<your-site>.vercel.app/api/health`
— it should say `{ "ok": true, "db": "sheets" }`.

## How the data is stored

One tab per table, first row = headers (the platform creates missing
tabs and headers itself on first use):

| Tab | What lives there |
|---|---|
| Users | Accounts (admin / staff / student). Passwords are stored as PBKDF2 `salt:hash` — **never plaintext, never in the Students/Staff tabs**. |
| Sessions | Login sessions (tokens are random; the token itself is stored, it is not a password). |
| Departments | The 5 departments. |
| Courses | The 6 courses (PU Science, PU Commerce, BCA, B.Com, BBA, BA). |
| Subjects | Subjects per course and semester. |
| Materials | Study-material metadata (file name, size, uploader). Files themselves are **not** in the sheet — see below. |
| Marks | Internal (out of 20) + External (out of 80) per student per subject. |
| Announcements | Notice-board posts. |
| Events | College events. |
| Activities | Sports / NSS activities. |
| Enquiries | Public enquiry-form submissions. |
| Settings | Key/value rows: About, Vision, Mission, the 80+20 assessment note, contact details, Drive link. |
| Students | Mirror of the student list (name, email, phone, course, semester, status) — the human-friendly view of the same data. |
| Staff | Mirror of the staff list (name, department, role, status). |

The platform **seeds the 5 departments and 6 courses automatically** on
first use if the tabs are empty. It also **migrates the older
human-labelled tabs** (e.g. "Internal (out of 20)", "Assessment note")
to the current layout on first use, keeping the existing rows and their
values — including the student and announcement already in the sheet.

**Editing the sheet by hand works** (e.g. adding an announcement row),
but keep the first header row exactly as it is, don't add columns, and
don't put passwords in any tab — imported Students rows have no password
until an admin sets one in the platform.

## What is NOT in the sheet

- **Uploaded files** (study materials, photos). Those go to Supabase
  Storage (bucket `files`) when `SUPABASE_URL` +
  `SUPABASE_SERVICE_ROLE_KEY` are set in Vercel; without them, uploads
  fall back to local disk on the server, which does **not** persist on
  Vercel — so set the Supabase vars too if file uploads matter.
- **Passwords** are hashed before they are written, as above.

## Local development

Without `GOOGLE_SERVICE_ACCOUNT_JSON`, the app uses a local SQLite
file (`./data/vedantha.db`, or `SQLITE_PATH`) — no setup needed. To
develop against the real sheet, set the two env vars locally and run
`bun run dev`. Do **not** commit the JSON key or put it in `.env` files
that are checked in (`.env*` is git-ignored).

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `/api/health` says `"db": "unconfigured"` | `GOOGLE_SERVICE_ACCOUNT_JSON` is not set in Vercel (or the deployment was not redeployed after adding it). |
| `Permission denied` / 403 from Google | The sheet was not shared with the service-account email as **Editor** (step 4), or the Sheets API is not enabled (step 1). |
| `Invalid service account key` | The pasted JSON is truncated or has extra characters — re-copy the whole downloaded file. |
| Data edited in the sheet doesn't show | Refresh the page — reads are cached only for one request, so a reload always shows the latest sheet. |
| `GOOGLE_SHEETS_SPREADSHEET_ID` wrong | The platform reads the sheet with that ID; check the ID in the sheet's URL. |
