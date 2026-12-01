// Vercel serverless entry point for the Express backend (SOURCE for the
// prebuilt function bundle — see package.json "build:api").
//
// Vercel serves the built client from `client/dist` (see vercel.json) and
// rewrites /api/* to the prebuilt `api/handler.mjs` function.
//
// Why prebuilt? Vercel bundles api/*.ts itself as ESM (package.json has
// "type": "module"), and esbuild's ESM output cannot run Express's CJS
// dependency `depd` ("Dynamic require of 'path' is not supported") —
// every /api route crashed at import time with FUNCTION_INVOCATION_FAILED,
// including /api/health. A Bun-built bundle handles the CJS interop
// correctly, so Vercel deploys the bundle instead of compiling this file.
//
// Nothing here initialises the database at import time: the first request
// lazily connects (Google Sheets when GOOGLE_SERVICE_ACCOUNT_JSON is set,
// otherwise Supabase Postgres when DATABASE_URL is set). If neither is
// configured, requests answer with a readable 503 JSON error instead of
// crashing the function (see backend/src/db.ts + backend/SHEETS_SETUP.md).

import app from "./server";

export default app;
