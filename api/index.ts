// Vercel serverless entry point for the Express backend.
//
// Vercel serves the built client from `client/dist` (see vercel.json) and
// rewrites /api/* to this function. The Express app is exported directly —
// Vercel treats it as the request handler. Requires DATABASE_URL (Supabase
// Postgres) in the Vercel project settings; without it the function would
// try to use a local SQLite file, which does not persist on serverless.

import app from "../backend/src/server";

export default app;
