// Database layer. Three backends, chosen by environment (first match wins):
//
//   1. Google Sheets — when GOOGLE_SERVICE_ACCOUNT_JSON is set. This is the
//      database on Vercel (see backend/SHEETS_SETUP.md). The Sheets handle
//      speaks the same drizzle query-builder API as the other backends, so
//      services.ts runs unchanged on it (see sheets-db.ts).
//   2. Supabase Postgres — when DATABASE_URL is set (and Sheets is not).
//   3. Local SQLite file — for development only.
//
// On Vercel (process.env.VERCEL) with neither Sheets nor Postgres
// configured, getDb() throws DatabaseNotConfiguredError instead of
// touching the read-only serverless filesystem — the route layer turns
// that into a readable 503 JSON error, never a 500 function crash.
//
// The service layer talks to the database only through drizzle's query
// builder, which is the same fluent API on both SQL dialects, and only
// relies on the two schemas having identical table/column names (see
// schema-sqlite.ts and schema-pg.ts). Because drizzle types the query
// builder per dialect, the handle is typed as `any` here — the Zod schemas
// in schemas.ts still validate every response shape at the route boundary,
// and the smoke tests in backend/README.md exercise every endpoint.
//
// Migrations run automatically on first use (CREATE TABLE IF NOT EXISTS),
// so a fresh database — local or Supabase — works with no manual step.
// Set DB_AUTO_MIGRATE=0 to disable that behaviour. (Sheets tabs are
// created/migrated by sheets-db.ts instead.)

import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { PG_MIGRATION_SQL, SQLITE_MIGRATION_SQL } from "./migrations";
import { sheetsConfigured } from "./sheets-client";
import { buildSheetsHandle } from "./sheets-db";

export type DbKind = "postgres" | "sqlite" | "sheets";

/** Thrown when no database is configured (Vercel without Sheets/Postgres). */
export class DatabaseNotConfiguredError extends Error {
  readonly status = 503;
  constructor() {
    super(
      "The database is not configured yet. Set GOOGLE_SERVICE_ACCOUNT_JSON " +
        "(Google Sheets — see backend/SHEETS_SETUP.md) or DATABASE_URL " +
        "(Supabase Postgres) in the Vercel project settings and redeploy.",
    );
    this.name = "DatabaseNotConfiguredError";
  }
}

export interface DbHandle {
  /** Drizzle database handle (dialect-typed as `any`; see header comment). */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: any;
  schema: typeof import("./schema-sqlite");
  kind: DbKind;
  /** Raw SQLite client (Bun Database / node:sqlite DatabaseSync), for DDL. */
  rawClient?: { exec: (sql: string) => void };
  /** Start a new request (Sheets only; restarts same-request memoisation, keeps the 60s cross-request cache). */
  beginRequest?: () => void;
}

let handle: DbHandle | null = null;
let migratePromise: Promise<void> | null = null;

function isPostgres(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

async function buildHandle(): Promise<DbHandle> {
  // Google Sheets first: on Vercel this is the database (see
  // backend/SHEETS_SETUP.md). buildSheetsHandle creates/migrates tabs.
  if (sheetsConfigured()) {
    return buildSheetsHandle();
  }
  if (isPostgres()) {
    const { Pool } = await import("pg");
    const { drizzle } = await import("drizzle-orm/node-postgres");
    const schema = await import("./schema-pg");
    const useSsl =
      process.env.PGSSL === "true" ||
      (process.env.DATABASE_URL ?? "").includes("supabase.co");
    const pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: useSsl ? { rejectUnauthorized: false } : undefined,
      max: 5,
    });
    return { db: drizzle(pool, { schema }), schema: schema as never, kind: "postgres" };
  }

  if (process.env.VERCEL) {
    // Neither Sheets nor Postgres is configured, and the serverless
    // filesystem is read-only — a local SQLite file cannot be created
    // here. Throw a catchable error (the route layer answers 503 JSON)
    // instead of crashing the function with a filesystem error.
    throw new DatabaseNotConfiguredError();
  }

  // Local development: a SQLite file. The driver is imported lazily so
  // Vercel (which always sets DATABASE_URL) never loads it.
  // No native SQLite module is used anywhere: Bun uses its built-in
  // bun:sqlite driver and Node uses its built-in node:sqlite driver —
  // both through the same drizzle query builder, so the service layer
  // never sees the difference.
  const schema = await import("./schema-sqlite");
  const dbPath =
    process.env.SQLITE_PATH ?? join(process.cwd(), "data", "vedantha.db");
  mkdirSync(dirname(dbPath), { recursive: true });
  const isBun = typeof (globalThis as { Bun?: unknown }).Bun !== "undefined";
  if (isBun) {
    // Computed specifiers on purpose: bundlers (Bun.build, Vercel's nft)
    // must NOT resolve or inline the Bun-only drivers — `bun:sqlite`
    // exists only at runtime under Bun, and drizzle-orm/bun-sqlite
    // statically imports it. This branch never runs anywhere else.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const bunSqlite = (await import(["bun", "sqlite"].join(":"))) as any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const bunDrizzle = (await import(["drizzle-orm", "bun-sqlite"].join("/"))) as any;
    const sqlite = new bunSqlite.Database(dbPath);
    sqlite.exec("PRAGMA journal_mode = WAL;");
    return {
      db: bunDrizzle.drizzle(sqlite, { schema }),
      schema: schema as never,
      kind: "sqlite",
      rawClient: sqlite,
    };
  }
  // Node: use the built-in node:sqlite driver (Node 22+) through
  // drizzle-orm/sqlite-proxy — no native module is installed or compiled,
  // so `bun install` / `npm install` works on Vercel's Node runtime.
  // Same treatment as bun:sqlite: computed specifiers so bundlers must
  // NOT resolve or inline the Node-only driver. This branch only runs
  // under Node. (drizzle-orm has no node-sqlite driver in 0.45.x; the
  // proxy callback maps drizzle's run/all/get/values methods onto
  // DatabaseSync. No transactions are used anywhere in the service layer.)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const nodeSqlite = (await import(["node", "sqlite"].join(":"))) as any;
  const { drizzle } = await import("drizzle-orm/sqlite-proxy");
  const sqlite = new nodeSqlite.DatabaseSync(dbPath);
  sqlite.exec("PRAGMA journal_mode = WAL;");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = drizzle(async (sql: string, params: any[], method: string) => {
    const stmt = sqlite.prepare(sql);
    if (method === "run") {
      stmt.run(...params);
      return { rows: [] };
    }
    // drizzle-orm/sqlite-proxy maps result rows positionally
    // (mapResultRow reads row[columnIndex]), so rows must be returned as
    // arrays of values in SELECT column order — not as objects. For "get"
    // the callback returns the single row itself (see mapGetResult).
    if (method === "get") {
      const row = stmt.get(...params);
      // `rows` is the single row itself here (or undefined when no row
      // matched); cast keeps the callback's `{ rows: any[] }` type happy.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return { rows: (row === undefined ? undefined : Object.values(row)) as any };
    }
    if (method === "values") {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return { rows: (stmt.all(...params) as any[]).map((r) => Object.values(r)) };
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return { rows: (stmt.all(...params) as any[]).map((r) => Object.values(r)) };
  }, { schema });
  return { db, schema: schema as never, kind: "sqlite", rawClient: sqlite };
}

async function runMigration(h: DbHandle): Promise<void> {
  // Sheets tabs are created/migrated by the Sheets store itself.
  if (h.kind === "sheets") return;
  if (process.env.DB_AUTO_MIGRATE === "0") return;
  // Embedded SQL (see migrations.ts): the Vercel serverless bundle does
  // not guarantee non-JS asset files travel with the function, so the DDL
  // lives in code, not on disk.
  const sql = h.kind === "postgres" ? PG_MIGRATION_SQL : SQLITE_MIGRATION_SQL;
  if (h.kind === "postgres") {
    // The pg drizzle instance wraps a Pool; run the DDL through a raw query.
    await h.db.execute(sql as never);
  } else {
    // Both SQLite drivers expose a raw client with .exec() on the handle.
    if (!h.rawClient) throw new Error("SQLite handle has no raw client for migrations");
    h.rawClient.exec(sql);
  }
}

/** Returns the (singleton) database handle, migrating on first use. */
export async function getDb(): Promise<DbHandle> {
  if (!handle) handle = await buildHandle();
  if (!migratePromise) migratePromise = runMigration(handle);
  await migratePromise;
  return handle;
}

/**
 * Which database the current environment selects, without initialising
 * anything (safe to call from /api/health on every request).
 * "unconfigured" means Vercel with neither Sheets nor Postgres set up.
 */
export function dbKind(): DbKind | "unconfigured" {
  if (sheetsConfigured()) return "sheets";
  if (isPostgres()) return "postgres";
  if (process.env.VERCEL) return "unconfigured";
  return "sqlite";
}
