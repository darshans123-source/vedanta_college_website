// Database layer: Supabase Postgres when DATABASE_URL is set, otherwise a
// local SQLite file for development.
//
// The service layer talks to the database only through drizzle's query
// builder, which is the same fluent API on both dialects, and only relies
// on the two schemas having identical table/column names (see
// schema-sqlite.ts and schema-pg.ts). Because drizzle types the query
// builder per dialect, the handle is typed as `any` here — the Zod schemas
// in schemas.ts still validate every response shape at the route boundary,
// and the smoke tests in backend/README.md exercise every endpoint.
//
// Migrations run automatically on first use (CREATE TABLE IF NOT EXISTS),
// so a fresh database — local or Supabase — works with no manual step.
// Set DB_AUTO_MIGRATE=0 to disable that behaviour.

import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { PG_MIGRATION_SQL, SQLITE_MIGRATION_SQL } from "./migrations";

export type DbKind = "postgres" | "sqlite";

export interface DbHandle {
  /** Drizzle database handle (dialect-typed as `any`; see header comment). */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: any;
  schema: typeof import("./schema-sqlite");
  kind: DbKind;
  /** Raw SQLite client (Bun Database / node:sqlite DatabaseSync), for DDL. */
  rawClient?: { exec: (sql: string) => void };
}

let handle: DbHandle | null = null;
let migratePromise: Promise<void> | null = null;

function isPostgres(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

async function buildHandle(): Promise<DbHandle> {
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

/** "postgres" when DATABASE_URL is set, otherwise "sqlite". */
export function dbKind(): DbKind {
  return isPostgres() ? "postgres" : "sqlite";
}
