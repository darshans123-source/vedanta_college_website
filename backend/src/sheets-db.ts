// Google Sheets database: a drizzle-compatible handle backed by Sheets.
//
// Why this shape: services.ts and auth.ts talk to the database only through
// drizzle's query builder (`select().from().where().orderBy().limit()`,
// `insert().values().returning()`, `update().set().where()`,
// `delete().where()`, plus `eq` / `and` / `inArray` / `asc` / `desc`).
// This file implements that same surface on top of the workbook, so the
// service layer needs NO changes to run on Sheets. The drizzle condition
// objects are plain `SQL` values whose `queryChunks` we flatten and parse
// (StringChunk / Column / Param / nested SQL / Param arrays) — the only
// operators used anywhere are `=`, `in (...)` and `and`.
//
// One tab per table (see sheets-map.ts). Tabs are created and legacy
// human tabs migrated on first use (see SheetsStore.ensure). The Users
// tab is the canonical users store; the old Students / Staff tabs are
// kept in sync as human-readable mirrors, and their existing rows are
// imported into Users once (passwords were never in the Sheet, so imported
// accounts have no password until an admin sets one).
//
// Reads are cached across requests (see SheetsStore): non-auth tabs are
// re-read at most once every CACHE_TTL_MS so a burst of page loads does
// not burn the shared Google Sheets read quota (300 reads/min) and trip
// a 429; a whole tab is rewritten on mutation and the cache entry for
// that tab is dropped, so admin changes show up on the very next read.
// The users/sessions tabs are NEVER served cross-request — a password
// change, a disabled account, or a revoked session must take effect on
// the next login/session check. Within one request every tab is still
// memoised (beginRequest() starts a new request).

import { getTableColumns } from "drizzle-orm";
import type { DbHandle } from "./db";
import * as schemaSqlite from "./schema-sqlite";
import {
  createSheetsClient,
  rangeOf,
  SheetsError,
  type SheetsClient,
} from "./sheets-client";
import {
  canonicalHeaders,
  headersMatch,
  recordToRow,
  rowToRecord,
  SETTINGS_LABEL_ALIASES,
  TABLE_DEFS,
  tableDef,
  type TableDef,
} from "./sheets-map";

// ---------------------------------------------------------------------------
// Drizzle column / table identity
// ---------------------------------------------------------------------------

const DRIZZLE_TABLES: Record<string, unknown> = {
  users: schemaSqlite.users,
  sessions: schemaSqlite.sessions,
  departments: schemaSqlite.departments,
  courses: schemaSqlite.courses,
  subjects: schemaSqlite.subjects,
  materials: schemaSqlite.materials,
  marks: schemaSqlite.marks,
  announcements: schemaSqlite.announcements,
  events: schemaSqlite.events,
  activities: schemaSqlite.activities,
  enquiries: schemaSqlite.enquiries,
  settings: schemaSqlite.settings,
};

interface ColInfo {
  tableKey: string;
  prop: string;
}

const colInfo = new Map<unknown, ColInfo>();
const tableByObject = new Map<unknown, TableDef>();
for (const [key, table] of Object.entries(DRIZZLE_TABLES)) {
  tableByObject.set(table, tableDef(key));
  const cols = getTableColumns(table as never) as Record<string, unknown>;
  for (const [prop, col] of Object.entries(cols)) {
    colInfo.set(col, { tableKey: key, prop });
  }
}

function defForTable(table: unknown): TableDef {
  const def = tableByObject.get(table);
  if (!def) throw new SheetsError("Unknown table passed to the Sheets database.");
  return def;
}

// ---------------------------------------------------------------------------
// Drizzle SQL -> predicate / order spec
// ---------------------------------------------------------------------------

type Tok =
  | { t: "col"; prop: string; tableKey: string }
  | { t: "param"; value: unknown }
  | { t: "text"; s: string }
  | { t: "list"; values: unknown[] };

function flattenChunks(chunks: unknown[]): Tok[] {
  const out: Tok[] = [];
  for (const c of chunks) {
    if (c === null || c === undefined) continue;
    if (Array.isArray(c)) {
      out.push({
        t: "list",
        values: c.map((p) =>
          p && typeof p === "object" && "value" in p
            ? (p as { value: unknown }).value
            : p,
        ),
      });
      continue;
    }
    if (typeof c === "object") {
      const o = c as Record<string, unknown>;
      if (Array.isArray(o.queryChunks)) {
        out.push(...flattenChunks(o.queryChunks as unknown[]));
        continue;
      }
      if (
        Array.isArray(o.value) &&
        (o.value as unknown[]).every((v) => typeof v === "string")
      ) {
        out.push({ t: "text", s: (o.value as string[]).join("") });
        continue;
      }
      if (typeof o.name === "string" && "table" in o) {
        const info = colInfo.get(c);
        out.push({
          t: "col",
          prop: info?.prop ?? (o.name as string),
          tableKey: info?.tableKey ?? "",
        });
        continue;
      }
      if ("value" in o) {
        out.push({ t: "param", value: o.value });
        continue;
      }
    }
    if (typeof c === "string") {
      out.push({ t: "text", s: c });
      continue;
    }
    throw new SheetsError("Unsupported drizzle condition in Sheets query.");
  }
  return out;
}

function valuesEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === null || a === undefined || b === null || b === undefined) return a === b;
  if (a instanceof Date || b instanceof Date) {
    const ta = a instanceof Date ? a.getTime() : new Date(String(a)).getTime();
    const tb = b instanceof Date ? b.getTime() : new Date(String(b)).getTime();
    return ta === tb;
  }
  if (typeof a === "number" || typeof b === "number") return Number(a) === Number(b);
  return String(a) === String(b);
}

type Predicate = (rec: Record<string, unknown>) => boolean;

class TokenParser {
  private i = 0;
  constructor(private toks: Tok[]) {}

  parseExpr(): Predicate {
    let left = this.parseTerm();
    while (this.peekText() === "and") {
      this.i += 1;
      const right = this.parseTerm();
      const prev = left;
      left = (rec) => prev(rec) && right(rec);
    }
    return left;
  }

  private peekText(): string | null {
    const t = this.toks[this.i];
    return t && t.t === "text" ? t.s.trim().toLowerCase() : null;
  }

  private parseTerm(): Predicate {
    if (this.peekText() === "(") {
      this.i += 1;
      const inner = this.parseExpr();
      if (this.peekText() === ")") this.i += 1;
      return inner;
    }
    const col = this.toks[this.i];
    if (!col || col.t !== "col") {
      throw new SheetsError("Cannot parse the condition used in a Sheets query.");
    }
    this.i += 1;
    const op = this.peekText();
    if (op === "=") {
      this.i += 1;
      const p = this.toks[this.i];
      if (!p || p.t !== "param") {
        throw new SheetsError("Cannot parse the condition used in a Sheets query.");
      }
      this.i += 1;
      const prop = col.prop;
      const val = p.value;
      return (rec) => valuesEqual(rec[prop], val);
    }
    if (op === "in") {
      this.i += 1;
      const l = this.toks[this.i];
      if (!l || l.t !== "list") {
        throw new SheetsError("Cannot parse the condition used in a Sheets query.");
      }
      this.i += 1;
      const prop = col.prop;
      const vals = l.values;
      return (rec) => vals.some((v) => valuesEqual(rec[prop], v));
    }
    throw new SheetsError(`Unsupported operator in Sheets query: ${op ?? "?"}`);
  }
}

function conditionToPredicate(sql: unknown): Predicate {
  const chunks = (sql as { queryChunks?: unknown[] })?.queryChunks;
  if (!Array.isArray(chunks)) {
    throw new SheetsError("Unsupported condition passed to the Sheets database.");
  }
  const toks = flattenChunks(chunks).filter(
    (t) => !(t.t === "text" && t.s.trim() === ""),
  );
  if (toks.length === 0) return () => true;
  return new TokenParser(toks).parseExpr();
}

function orderToSpec(sql: unknown): { prop: string; dir: "asc" | "desc" } {
  const chunks = (sql as { queryChunks?: unknown[] })?.queryChunks;
  if (!Array.isArray(chunks)) {
    throw new SheetsError("Unsupported ordering passed to the Sheets database.");
  }
  const toks = flattenChunks(chunks).filter(
    (t) => !(t.t === "text" && t.s.trim() === ""),
  );
  const col = toks.find((t) => t.t === "col");
  const text = toks
    .filter((t): t is { t: "text"; s: string } => t.t === "text")
    .map((t) => t.s)
    .join(" ")
    .toLowerCase();
  if (!col || col.t !== "col") {
    throw new SheetsError("Cannot parse the ordering used in a Sheets query.");
  }
  return { prop: col.prop, dir: text.includes("desc") ? "desc" : "asc" };
}

function projectRow(
  row: Record<string, unknown>,
  fields?: Record<string, unknown>,
): Record<string, unknown> {
  if (!fields) return { ...row };
  const out: Record<string, unknown> = {};
  for (const [alias, col] of Object.entries(fields)) {
    const info = colInfo.get(col);
    out[alias] = info ? row[info.prop] : undefined;
  }
  return out;
}

function compareValues(a: unknown, b: unknown): number {
  if (a === b) return 0;
  if (a === null || a === undefined) return -1;
  if (b === null || b === undefined) return 1;
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime();
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a) < String(b) ? -1 : 1;
}

// ---------------------------------------------------------------------------
// Store: table load / persist / mutate over one SheetsClient
// ---------------------------------------------------------------------------

type Conflict =
  | { mode: "none" }
  | { mode: "ignore" }
  | { mode: "update"; targetProp: string; set: Record<string, unknown> };

/** How long a non-auth tab read is served from the cross-request cache.
 *  60s keeps a burst of page loads to ~1 Sheet read per tab per minute
 *  instead of ~1 per load, far under the shared 300-reads/min quota. */
const CACHE_TTL_MS = 60_000;

/**
 * Auth-critical tables are NEVER served cross-request: a password change,
 * a disabled account, or a revoked session must take effect on the very
 * next login/session check, not up to a minute later.
 */
const AUTH_TABLES = new Set(["users", "sessions"]);

interface CacheEntry {
  rows: Record<string, unknown>[];
  /** ms timestamp of the fetch that filled this entry. */
  at: number;
  /** Request counter value when this entry was fetched. */
  req: number;
}

export class SheetsStore {
  /** Cross-request read cache: one entry per table. */
  private cache = new Map<string, CacheEntry>();
  /** Increments on every beginRequest(); same-request memoisation is
   *  keyed off this, so a tab read twice in one request hits the Sheet
   *  at most once even for the auth tables. */
  private requestId = 0;
  private ensured = false;
  private ensuring = false;
  private ensurePromise: Promise<void> | null = null;

  constructor(private client: SheetsClient) {}

  /**
   * Start a new request: same-request memoisation restarts, but the
   * cross-request cache survives (TTL-checked in load()).
   */
  beginRequest(): void {
    this.requestId += 1;
  }

  // -- reads ---------------------------------------------------------------

  async load(def: TableDef): Promise<Record<string, unknown>[]> {
    await this.ensure();
    const entry = this.cache.get(def.key);
    if (entry) {
      // Same request: memoised for every table, auth ones included.
      if (entry.req === this.requestId) return entry.rows;
      // Across requests: non-auth tabs are served from cache until the
      // TTL expires; users/sessions are always re-read (auth must never
      // be stale — see AUTH_TABLES).
      if (!AUTH_TABLES.has(def.key) && Date.now() - entry.at < CACHE_TTL_MS) {
        return entry.rows;
      }
    }
    const rows = await this.loadFresh(def);
    return rows;
  }

  /**
   * Always read the tab from the Sheet and refresh the cache entry.
   * Used by the mutating methods so a write is based on the current
   * Sheet state, not on a cached snapshot.
   */
  private async loadFresh(def: TableDef): Promise<Record<string, unknown>[]> {
    const values = await this.client.getValues(rangeOf(def.tab, "A1:Z1000"));
    const headers = values[0] ?? [];
    const rows: Record<string, unknown>[] = [];
    for (const row of values.slice(1)) {
      if (row.every((c) => c === "")) continue;
      rows.push(rowToRecord(def, headers, row));
    }
    if (def.key === "settings") {
      // Normalise human labels from the old hand-maintained tab
      // ("Assessment note" -> assessment_note) and drop duplicates.
      const seen = new Set<string>();
      const normalised: Record<string, unknown>[] = [];
      for (const row of rows) {
        const key = SETTINGS_LABEL_ALIASES[String(row.key ?? "")] ?? String(row.key ?? "");
        if (seen.has(key)) continue;
        seen.add(key);
        normalised.push({ ...row, key });
      }
      this.cache.set(def.key, { rows: normalised, at: Date.now(), req: this.requestId });
      return normalised;
    }
    this.cache.set(def.key, { rows, at: Date.now(), req: this.requestId });
    return rows;
  }

  async findById(def: TableDef, id: number): Promise<Record<string, unknown> | null> {
    const rows = await this.load(def);
    return rows.find((r) => r.id === id) ?? null;
  }

  // -- writes --------------------------------------------------------------

  /** Apply field defaults to a record about to be inserted. */
  fillDefaults(def: TableDef, values: Record<string, unknown>): Record<string, unknown> {
    const rec: Record<string, unknown> = { ...values };
    for (const field of def.fields) {
      if (field.display) continue;
      const v = rec[field.prop];
      if (v !== undefined && v !== null) continue;
      if (field.defaultValue) {
        rec[field.prop] = field.defaultValue();
        continue;
      }
      if (field.kind.startsWith("nullable-")) rec[field.prop] = null;
      else if (field.kind === "string") rec[field.prop] = "";
      else if (field.kind === "int" || field.kind === "number" || field.kind === "int01") {
        rec[field.prop] = 0;
      } else if (field.kind === "date") rec[field.prop] = new Date();
    }
    return rec;
  }

  private async displayFor(
    def: TableDef,
    record: Record<string, unknown>,
  ): Promise<Record<string, string>> {
    const display: Record<string, string> = {};
    // A record that already carries a display value (e.g. a legacy row
    // being migrated) keeps it — computed values only fill gaps.
    const keep = (prop: string): string | null => {
      const v = record[prop];
      return typeof v === "string" && v !== "" ? v : null;
    };
    if (def.key === "courses") {
      const dept =
        record.departmentId !== null && record.departmentId !== undefined
          ? await this.findById(tableDef("departments"), record.departmentId as number)
          : null;
      display.departmentName =
        keep("departmentName") ?? (dept ? String(dept.name ?? "") : "");
      const subs = await this.load(tableDef("subjects"));
      display.subjectCount =
        keep("subjectCount") ?? String(subs.filter((s) => s.courseId === record.id).length);
    } else if (def.key === "subjects") {
      const course =
        record.courseId !== null && record.courseId !== undefined
          ? await this.findById(tableDef("courses"), record.courseId as number)
          : null;
      display.courseName = keep("courseName") ?? (course ? String(course.name ?? "") : "");
      display.teacher = keep("teacher") ?? "";
    } else if (def.key === "marks") {
      const student =
        record.studentId !== null && record.studentId !== undefined
          ? await this.findById(tableDef("users"), record.studentId as number)
          : null;
      const subject =
        record.subjectId !== null && record.subjectId !== undefined
          ? await this.findById(tableDef("subjects"), record.subjectId as number)
          : null;
      display.studentName = keep("studentName") ?? (student ? String(student.name ?? "") : "");
      display.subjectName = keep("subjectName") ?? (subject ? String(subject.name ?? "") : "");
      const internal = record.internal as number | null;
      const external = record.external as number | null;
      const hasBoth =
        internal !== null && internal !== undefined && external !== null && external !== undefined;
      display.total =
        keep("total") ?? (hasBoth ? String(internal + external) : "");
      display.status = keep("status") ?? (hasBoth ? "Recorded" : "Partial");
    } else if (def.key === "departments") {
      const courses = await this.load(tableDef("courses"));
      display.courses =
        keep("courses") ??
        courses
          .filter((c) => c.departmentId === record.id)
          .map((c) => String(c.name))
          .join(", ");
    }
    return display;
  }

  /**
   * Rewrite a whole tab (headers + body) so no stale trailing rows survive.
   * `values.update` only overwrites the cells it is given: rewriting a tab
   * with fewer rows used to leave the old bottom rows in place, so deleted
   * rows came back on the next read. Write the new table first, then clear
   * the rows below it — a failed write leaves the old table intact (the
   * clear+write pair is not atomic, so a failed clear surfaces as an
   * error instead of silently keeping the stale rows).
   */
  private async rewriteTab(tab: string, rows: string[][]): Promise<void> {
    await this.client.updateValues(rangeOf(tab, "A1"), rows);
    const tailStart = rows.length + 1; // 1-based row just below the written table
    if (tailStart <= 1000) {
      await this.client.clearValues(rangeOf(tab, `A${tailStart}:Z1000`));
    }
  }

  private async persist(def: TableDef, rows: Record<string, unknown>[]): Promise<void> {
    const headers = canonicalHeaders(def);
    const out: string[][] = [headers];
    for (const row of rows) {
      const display = await this.displayFor(def, row);
      out.push(recordToRow(def, headers, row, display));
    }
    await this.rewriteTab(def.tab, out);
    // The tab changed on the Sheet: drop the cached snapshot so the
    // next read re-fetches (admin changes are visible immediately,
    // never stale for a TTL).
    this.cache.delete(def.key);
  }

  /**
   * Insert rows, honouring the conflict mode. Returns the FULL inserted /
   * merged records — callers project them (`.returning(...)`) themselves,
   * because mirror sync needs the whole record (role, email, …).
   */
  async insertRows(
    def: TableDef,
    valuesList: Record<string, unknown>[],
    conflict: Conflict,
  ): Promise<Record<string, unknown>[]> {
    await this.ensure();
    const rows = await this.loadFresh(def);
    const out: Record<string, unknown>[] = [];
    for (const values of valuesList) {
      const rec = this.fillDefaults(def, values);
      if (def.pk === "id" && (rec.id === undefined || rec.id === null || rec.id === 0)) {
        rec.id = rows.reduce((m, r) => Math.max(m, (r.id as number) || 0), 0) + 1;
      }
      const pkValue = rec[def.pk];
      const existingIdx = rows.findIndex((r) => valuesEqual(r[def.pk], pkValue));
      if (existingIdx >= 0) {
        if (conflict.mode === "ignore") continue;
        if (conflict.mode === "update") {
          const merged = { ...rows[existingIdx], ...conflict.set };
          rows[existingIdx] = merged;
          out.push(merged);
          continue;
        }
      }
      rows.push(rec);
      out.push(rec);
    }
    await this.persist(def, rows);
    return out;
  }

  async updateRows(
    def: TableDef,
    pred: Predicate,
    patch: Record<string, unknown>,
  ): Promise<{ before: Record<string, unknown>[]; after: Record<string, unknown>[] }> {
    await this.ensure();
    const rows = await this.loadFresh(def);
    const before: Record<string, unknown>[] = [];
    const after: Record<string, unknown>[] = [];
    let changed = false;
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i] as Record<string, unknown>;
      if (!pred(row)) continue;
      before.push({ ...row });
      rows[i] = { ...row, ...patch };
      after.push(rows[i] as Record<string, unknown>);
      changed = true;
    }
    if (changed) await this.persist(def, rows);
    return { before, after };
  }

  async deleteRows(
    def: TableDef,
    pred: Predicate,
  ): Promise<Record<string, unknown>[]> {
    await this.ensure();
    const rows = await this.loadFresh(def);
    const removed = rows.filter((r) => pred(r));
    if (removed.length === 0) return [];
    const kept = rows.filter((r) => !pred(r));
    await this.persist(def, kept);
    return removed;
  }

  // -- mirrors: Students / Staff tabs --------------------------------------

  private async mirrorHeaders(tab: string, headers: string[]): Promise<void> {
    const values = await this.client.getValues(rangeOf(tab, "A1:Z1"));
    const current = values[0] ?? [];
    if (!headersMatch(current, headers)) {
      const all = await this.client.getValues(rangeOf(tab, "A1:Z1000"));
      const body = all.slice(1).map((row) => {
        const out = headers.map((h) => {
          const idx = current.indexOf(h);
          return idx >= 0 ? (row[idx] ?? "") : "";
        });
        return out;
      });
      await this.rewriteTab(tab, [headers, ...body]);
    }
  }

  private async upsertMirrorRow(
    tab: string,
    headers: string[],
    keyHeader: string,
    keyValue: string,
    row: string[],
  ): Promise<void> {
    await this.mirrorHeaders(tab, headers);
    const all = await this.client.getValues(rangeOf(tab, "A1:Z1000"));
    const headerRow = all[0] ?? headers;
    const keyIdx = headerRow.indexOf(keyHeader);
    const body = all.slice(1);
    const idx = body.findIndex((r) => (r[keyIdx] ?? "") === keyValue);
    if (idx >= 0) body[idx] = row;
    else body.push(row);
    await this.rewriteTab(tab, [headerRow, ...body]);
  }

  private async removeMirrorRow(tab: string, keyHeader: string, keyValue: string): Promise<void> {
    const all = await this.client.getValues(rangeOf(tab, "A1:Z1000"));
    if (all.length === 0) return;
    const headerRow = all[0] as string[];
    const keyIdx = headerRow.indexOf(keyHeader);
    if (keyIdx < 0) return;
    const body = all.slice(1).filter((r) => (r[keyIdx] ?? "") !== keyValue);
    await this.rewriteTab(tab, [headerRow, ...body]);
  }

  /** Keep the human Students / Staff tabs in step with the Users tab. Best-effort. */
  async syncUserMirrors(
    before: Record<string, unknown> | null,
    after: Record<string, unknown> | null,
  ): Promise<void> {
    try {
      if (before && before.role === "student") {
        await this.removeMirrorRow("Students", "Email", String(before.email ?? ""));
      }
      if (before && before.role === "staff") {
        await this.removeMirrorRow("Staff", "Name", String(before.name ?? ""));
      }
      if (after && after.role === "student") {
        const course =
          after.courseId !== null && after.courseId !== undefined
            ? await this.findById(tableDef("courses"), after.courseId as number)
            : null;
        await this.upsertMirrorRow(
          "Students",
          ["Name", "Email", "Phone", "Course", "Semester", "Status"],
          "Email",
          String(after.email ?? ""),
          [
            String(after.name ?? ""),
            String(after.email ?? ""),
            String(after.phone ?? ""),
            course ? String(course.name ?? "") : "",
            after.semester !== null && after.semester !== undefined
              ? String(after.semester)
              : "",
            String(after.status ?? "active"),
          ],
        );
      }
      if (after && after.role === "staff") {
        const dept =
          after.departmentId !== null && after.departmentId !== undefined
            ? await this.findById(tableDef("departments"), after.departmentId as number)
            : null;
        await this.upsertMirrorRow(
          "Staff",
          ["Name", "Department", "Role", "Status", "Email"],
          "Name",
          String(after.name ?? ""),
          [
            String(after.name ?? ""),
            dept ? String(dept.name ?? "") : "",
            "staff",
            String(after.status ?? "active"),
            String(after.email ?? ""),
          ],
        );
      }
    } catch (err) {
      // Mirrors are a convenience view — the Users tab is always correct.
      console.warn("Students/Staff mirror sync failed (Users tab is still correct):", err);
    }
  }

  // -- setup: create / migrate tabs, import legacy users --------------------

  async ensure(): Promise<void> {
    if (this.ensured) return;
    // Re-entrant: migration code loads tables while ensure() is running
    // (e.g. resolving department names). The tabs it touches are already
    // ensured by then, so returning immediately is safe — and awaiting
    // our own promise would deadlock.
    if (this.ensuring) return;
    if (!this.ensurePromise) {
      this.ensuring = true;
      this.ensurePromise = this.doEnsure().then(
        () => {
          this.ensured = true;
          this.ensuring = false;
        },
        (err: unknown) => {
          this.ensuring = false;
          this.ensurePromise = null;
          throw err;
        },
      );
    }
    return this.ensurePromise;
  }

  private async readTab(tab: string): Promise<string[][]> {
    return this.client.getValues(rangeOf(tab, "A1:Z1000"));
  }

  private async migrateTabIfNeeded(def: TableDef): Promise<void> {
    const values = await this.readTab(def.tab);
    const headers = values[0] ?? [];
    const canonical = canonicalHeaders(def);
    if (headersMatch(headers, canonical)) return;
    if (def.legacyHeaders && headersMatch(headers, def.legacyHeaders)) {
      await this.migrateLegacyTab(def, values.slice(1));
      return;
    }
    throw new SheetsError(
      `The "${def.tab}" tab has unexpected headers (${headers.join(", ") || "empty"}). ` +
        `Expected: ${canonical.join(", ")}. Fix the header row in the Sheet or rename the tab.`,
    );
  }

  private async migrateLegacyTab(def: TableDef, legacyRows: string[][]): Promise<void> {
    const rows: Record<string, unknown>[] = [];
    const data = legacyRows.filter((r) => r.some((c) => c !== ""));
    if (def.key === "departments") {
      data.forEach((r, i) => {
        rows.push({ id: i + 1, name: r[0] ?? "", description: r[1] ?? "", courses: r[2] ?? "" });
      });
    } else if (def.key === "courses") {
      const depts = await this.load(tableDef("departments"));
      const byName = new Map(depts.map((d) => [String(d.name), d.id as number]));
      data.forEach((r, i) => {
        rows.push({
          id: i + 1,
          name: r[0] ?? "",
          category: r[1] ?? "",
          departmentId: byName.get(r[2] ?? "") ?? null,
          departmentName: r[2] ?? "",
          semesters: Number.parseInt(r[3] ?? "6", 10) || 6,
          subjectCount: Number.parseInt(r[4] ?? "0", 10) || 0,
          description: "",
        });
      });
    } else if (def.key === "subjects") {
      const courses = await this.load(tableDef("courses"));
      const byName = new Map(courses.map((c) => [String(c.name), c.id as number]));
      data.forEach((r, i) => {
        rows.push({
          id: i + 1,
          name: r[0] ?? "",
          courseId: byName.get(r[1] ?? "") ?? 0,
          courseName: r[1] ?? "",
          semester: Number.parseInt(r[2] ?? "1", 10) || 1,
          teacher: r[3] ?? "",
          code: "",
        });
      });
    } else if (def.key === "marks") {
      const users = await this.load(tableDef("users"));
      const subjects = await this.load(tableDef("subjects"));
      const userByName = new Map(users.map((u) => [String(u.name), u.id as number]));
      const subjByName = new Map(subjects.map((s) => [String(s.name), s.id as number]));
      data.forEach((r) => {
        const studentId = userByName.get(r[0] ?? "");
        const subjectId = subjByName.get(r[1] ?? "");
        if (studentId === undefined || subjectId === undefined) {
          console.warn(`Skipping legacy Marks row with unknown student/subject: ${r.join(" | ")}`);
          return;
        }
        rows.push({
          id: rows.length + 1,
          studentId,
          studentName: r[0] ?? "",
          subjectId,
          subjectName: r[1] ?? "",
          internal: r[2] ? Number.parseFloat(r[2]) : null,
          external: r[3] ? Number.parseFloat(r[3]) : null,
          total: r[4] ? Number.parseFloat(r[4]) : null,
          status: r[5] ?? "",
          updatedBy: null,
          updatedAt: new Date(),
        });
      });
    } else if (def.key === "announcements") {
      data.forEach((r, i) => {
        rows.push({
          id: i + 1,
          title: r[0] ?? "",
          body: r[1] ?? "",
          audience: r[2] ?? "all",
          pinned: 0,
          createdBy: null,
          createdAt: r[3] ? new Date(r[3]) : new Date(),
        });
      });
    } else if (def.key === "events") {
      data.forEach((r, i) => {
        rows.push({
          id: i + 1,
          title: r[0] ?? "",
          eventDate: r[1] ?? "",
          venue: r[2] ?? "",
          description: r[3] ?? "",
          category: "General",
          imageBlobKey: null,
          createdAt: new Date(),
        });
      });
    } else {
      throw new SheetsError(`No legacy migration defined for the "${def.tab}" tab.`);
    }
    await this.persist(def, rows);
  }

  private async importLegacyUsers(): Promise<void> {
    const usersDef = tableDef("users");
    const users = await this.load(usersDef);
    const known = new Set(users.map((u) => String(u.email ?? "").toLowerCase()));
    const courses = await this.load(tableDef("courses"));
    const depts = await this.load(tableDef("departments"));
    const courseByName = new Map(courses.map((c) => [String(c.name), c.id as number]));
    const deptByName = new Map(depts.map((d) => [String(d.name), d.id as number]));

    const readLegacy = async (
      tab: string,
      expected: string[],
    ): Promise<string[][]> => {
      const values = await this.readTab(tab);
      if (values.length === 0) return [];
      if (!headersMatch(values[0] as string[], expected)) {
        console.warn(`Skipping ${tab} import: headers do not match ${expected.join(", ")}`);
        return [];
      }
      return values.slice(1).filter((r) => r.some((c) => c !== ""));
    };

    const studentRows = await readLegacy("Students", [
      "Name",
      "Email",
      "Phone",
      "Course",
      "Semester",
      "Status",
    ]);
    for (const r of studentRows) {
      const email = (r[1] ?? "").toLowerCase();
      if (!email || known.has(email)) continue;
      known.add(email);
      await this.insertRows(
        usersDef,
        [
          {
            role: "student",
            name: r[0] ?? "",
            email,
            passwordHash: "",
            phone: r[2] ?? "",
            status: r[5] ?? "active",
            courseId: courseByName.get(r[3] ?? "") ?? null,
            semester: r[4] ? Number.parseInt(r[4], 10) || null : null,
          },
        ],
        { mode: "none" },
      );
    }

    const staffRows = await readLegacy("Staff", ["Name", "Department", "Role", "Status"]);
    for (const r of staffRows) {
      // The old Staff tab has no email column, so a staff row cannot become
      // a sign-in account on its own — the admin creates staff accounts in
      // the platform with an email. (Rows imported after an Email column
      // is added are picked up by the mirror sync instead.)
      console.warn(
        `Skipping Staff import for "${r[0] ?? ""}": the Staff tab has no email, so no sign-in account can be created from it. Create the staff account in the platform instead.`,
      );
      void deptByName;
    }
  }

  private async doEnsure(): Promise<void> {
    const existing = new Set(await this.client.listSheets());
    // Structural tabs first (departments -> courses -> subjects), then the
    // rest; marks last because its legacy migration resolves names.
    const ordered = [...TABLE_DEFS].sort((a, b) => {
      const order = ["settings", "departments", "courses", "subjects", "users", "sessions", "materials", "announcements", "events", "activities", "enquiries", "marks"];
      return order.indexOf(a.key) - order.indexOf(b.key);
    });
    for (const def of ordered) {
      if (def.key === "marks") continue; // migrated after the user import
      if (!existing.has(def.tab)) {
        await this.client.addSheet(def.tab);
        await this.client.updateValues(rangeOf(def.tab, "A1"), [canonicalHeaders(def)]);
        existing.add(def.tab);
        continue;
      }
      await this.migrateTabIfNeeded(def);
    }
    await this.importLegacyUsers();
    const marksDef = tableDef("marks");
    if (!existing.has(marksDef.tab)) {
      await this.client.addSheet(marksDef.tab);
      await this.client.updateValues(rangeOf(marksDef.tab, "A1"), [canonicalHeaders(marksDef)]);
    } else {
      await this.migrateTabIfNeeded(marksDef);
    }
  }
}

// ---------------------------------------------------------------------------
// Drizzle-compatible query builders over the store
// ---------------------------------------------------------------------------

function tableDefFor(table: unknown): TableDef {
  return defForTable(table);
}

class SheetsSelectBuilder {
  private table: unknown = null;
  private cond: Predicate | null = null;
  private orders: { prop: string; dir: "asc" | "desc" }[] = [];
  private limitN: number | null = null;

  constructor(
    private store: SheetsStore,
    private fields?: Record<string, unknown>,
  ) {}

  from(table: unknown): this {
    this.table = table;
    return this;
  }

  where(cond: unknown): this {
    this.cond = conditionToPredicate(cond);
    return this;
  }

  orderBy(...orders: unknown[]): this {
    this.orders = orders.map((o) => orderToSpec(o));
    return this;
  }

  limit(n: number): this {
    this.limitN = n;
    return this;
  }

  then(
    resolve: (v: Record<string, unknown>[]) => void,
    reject: (e: unknown) => void,
  ): void {
    this.exec().then(resolve, reject);
  }

  private async exec(): Promise<Record<string, unknown>[]> {
    const def = tableDefFor(this.table);
    let rows = await this.store.load(def);
    if (this.cond) rows = rows.filter(this.cond);
    if (this.orders.length > 0) {
      const specs = this.orders;
      rows = [...rows].sort((a, b) => {
        for (const s of specs) {
          const c = compareValues(a[s.prop], b[s.prop]);
          if (c !== 0) return s.dir === "asc" ? c : -c;
        }
        return 0;
      });
    }
    if (this.limitN !== null) rows = rows.slice(0, this.limitN);
    return rows.map((r) => projectRow(r, this.fields));
  }
}

class SheetsInsertBuilder {
  private conflict: Conflict = { mode: "none" };
  private returningFields?: Record<string, unknown>;

  constructor(
    private store: SheetsStore,
    private table: unknown,
  ) {}

  values(values: Record<string, unknown> | Record<string, unknown>[]): this {
    this.rows = Array.isArray(values) ? values : [values];
    return this;
  }

  private rows: Record<string, unknown>[] = [];

  returning(fields?: Record<string, unknown>): this {
    this.returningFields = fields;
    return this;
  }

  onConflictDoNothing(): this {
    this.conflict = { mode: "ignore" };
    return this;
  }

  onConflictDoUpdate(opts: { target: unknown; set: Record<string, unknown> }): this {
    const info = colInfo.get(opts.target);
    this.conflict = {
      mode: "update",
      targetProp: info?.prop ?? "",
      set: opts.set,
    };
    return this;
  }

  then(
    resolve: (v: Record<string, unknown>[]) => void,
    reject: (e: unknown) => void,
  ): void {
    this.exec().then(resolve, reject);
  }

  private async exec(): Promise<Record<string, unknown>[]> {
    const def = tableDefFor(this.table);
    const inserted = await this.store.insertRows(def, this.rows, this.conflict);
    if (def.key === "users") {
      for (const rec of inserted) {
        await this.store.syncUserMirrors(null, rec);
      }
    }
    return inserted.map((r) => projectRow(r, this.returningFields));
  }
}

class SheetsUpdateBuilder {
  private patch: Record<string, unknown> = {};
  private cond: Predicate | null = null;

  constructor(
    private store: SheetsStore,
    private table: unknown,
  ) {}

  set(patch: Record<string, unknown>): this {
    this.patch = patch;
    return this;
  }

  where(cond: unknown): this {
    this.cond = conditionToPredicate(cond);
    return this;
  }

  then(resolve: (v: unknown) => void, reject: (e: unknown) => void): void {
    this.exec().then(resolve, reject);
  }

  private async exec(): Promise<unknown> {
    const def = tableDefFor(this.table);
    const pred = this.cond ?? (() => true);
    const { before, after } = await this.store.updateRows(def, pred, this.patch);
    if (def.key === "users") {
      for (let i = 0; i < before.length; i += 1) {
        await this.store.syncUserMirrors(
          before[i] as Record<string, unknown>,
          after[i] as Record<string, unknown>,
        );
      }
    }
    return undefined;
  }
}

class SheetsDeleteBuilder {
  private cond: Predicate | null = null;

  constructor(
    private store: SheetsStore,
    private table: unknown,
  ) {}

  where(cond: unknown): this {
    this.cond = conditionToPredicate(cond);
    return this;
  }

  then(resolve: (v: unknown) => void, reject: (e: unknown) => void): void {
    this.exec().then(resolve, reject);
  }

  private async exec(): Promise<unknown> {
    const def = tableDefFor(this.table);
    const pred = this.cond ?? (() => true);
    const removed = await this.store.deleteRows(def, pred);
    if (def.key === "users") {
      for (const rec of removed) {
        await this.store.syncUserMirrors(rec, null);
      }
    }
    return undefined;
  }
}

/** Drizzle-shaped database handle backed by Google Sheets. */
export class SheetsDb {
  constructor(private store: SheetsStore) {}

  select(fields?: Record<string, unknown>): SheetsSelectBuilder {
    return new SheetsSelectBuilder(this.store, fields);
  }

  insert(table: unknown): SheetsInsertBuilder {
    return new SheetsInsertBuilder(this.store, table);
  }

  update(table: unknown): SheetsUpdateBuilder {
    return new SheetsUpdateBuilder(this.store, table);
  }

  delete(table: unknown): SheetsDeleteBuilder {
    return new SheetsDeleteBuilder(this.store, table);
  }

  /** No DDL step for Sheets — tabs are ensured in buildSheetsHandle. */
  async execute(_sql: string): Promise<void> {
    return undefined;
  }

  beginRequest(): void {
    this.store.beginRequest();
  }
}

/** Build the Sheets-backed DbHandle (creates/migrates tabs, imports legacy users). */
export async function buildSheetsHandle(client?: SheetsClient): Promise<DbHandle> {
  const sheetsClient = client ?? createSheetsClient();
  const store = new SheetsStore(sheetsClient);
  await store.ensure();
  const db = new SheetsDb(store);
  return {
    db,
    schema: schemaSqlite as never,
    kind: "sheets",
    beginRequest: () => store.beginRequest(),
  };
}
