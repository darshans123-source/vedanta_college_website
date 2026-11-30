// Vercel serverless entry point for the Express backend.
//
// Vercel serves the built client from `client/dist` (see vercel.json) and
// rewrites /api/* to this function. The Express app is exported directly —
// Vercel treats it as the request handler.
//
// Nothing here initialises the database at import time: the first request
// lazily connects (Google Sheets when GOOGLE_SERVICE_ACCOUNT_JSON is set,
// otherwise Supabase Postgres when DATABASE_URL is set). If neither is
// configured, requests answer with a readable 503 JSON error instead of
// crashing the function (see backend/src/db.ts + backend/SHEETS_SETUP.md).

import app from "../backend/src/server";

export default app;
