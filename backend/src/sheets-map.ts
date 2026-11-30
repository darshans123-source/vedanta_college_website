// Google Sheets table layout + pure row mapping for the Vedantha platform.
//
// Each logical table (users, sessions, departments, …) maps to one tab in
// the "Vedantha College - Academic Database" workbook. The mapping is pure
// functions — no network — so it is unit-testable with a fake client.
//
// Conventions:
//   * Every table has an integer `id` primary key, except `settings`
//     (primary key `key`) and `sessions` (primary key `token`).
//   * Sheet cells are always strings. `kind` says how to convert:
//     - "int" / "number": parsed as numbers ("int01" is a 0/1 flag stored
//       as "1"/"0" — the service layer compares `pinned === 1`).
//     - "date": an ISO string, read back as a Date.
//     - nullable kinds: an empty cell reads as null.
//   * `display` fields are human-readable columns that are NOT part of the
//     database row (e.g. Courses.Department holds the department NAME while
//     the record keeps departmentId). They are written from a resolver the
//     store supplies and ignored on read.
//   * `legacyHeaders` lists the header row of the pre-existing human tabs
//     (created by hand in 2026-11-30). When a tab still has those headers,
//     ensure() migrates it to the canonical headers and backfills IDs.

export type FieldKind =
  | "int"
  | "number"
  | "string"
  | "int01"
  | "date"
  | "nullable-int"
  | "nullable-number"
  | "nullable-string"
  | "nullable-date";

export interface FieldDef {
  prop: string;
  header: string;
  kind: FieldKind;
  /** Filled in on insert when the value is missing (e.g. createdAt). */
  defaultValue?: () => unknown;
  /** Human-readable column kept in the Sheet but not part of the record. */
  display?: boolean;
}

export interface TableDef {
  /** Logical table name, matching the drizzle table (users, sessions, …). */
  key: string;
  /** Sheet tab title. */
  tab: string;
  /** Primary-key prop. */
  pk: string;
  fields: FieldDef[];
  /** Header row of the old human-maintained tab, if it differs. */
  legacyHeaders?: string[];
}

const now = (): Date => new Date();

export const TABLE_DEFS: TableDef[] = [
  {
    key: "users",
    tab: "Users",
    pk: "id",
    fields: [
      { prop: "id", header: "ID", kind: "int" },
      { prop: "role", header: "Role", kind: "string" },
      { prop: "name", header: "Name", kind: "string" },
      { prop: "email", header: "Email", kind: "string" },
      { prop: "passwordHash", header: "PasswordHash", kind: "string" },
      { prop: "phone", header: "Phone", kind: "string" },
      { prop: "status", header: "Status", kind: "string", defaultValue: () => "active" },
      { prop: "courseId", header: "CourseId", kind: "nullable-int" },
      { prop: "semester", header: "Semester", kind: "nullable-int" },
      { prop: "departmentId", header: "DepartmentId", kind: "nullable-int" },
      { prop: "qualification", header: "Qualification", kind: "string" },
      { prop: "expertise", header: "Expertise", kind: "string" },
      { prop: "responsibilities", header: "Responsibilities", kind: "string" },
      { prop: "graduationYear", header: "GraduationYear", kind: "nullable-int" },
      { prop: "profession", header: "Profession", kind: "string" },
      { prop: "achievement", header: "Achievement", kind: "string" },
      { prop: "createdAt", header: "CreatedAt", kind: "date", defaultValue: now },
    ],
  },
  {
    key: "sessions",
    tab: "Sessions",
    pk: "token",
    fields: [
      { prop: "token", header: "Token", kind: "string" },
      { prop: "userId", header: "UserId", kind: "int" },
      { prop: "createdAt", header: "CreatedAt", kind: "date", defaultValue: now },
      { prop: "expiresAt", header: "ExpiresAt", kind: "date" },
    ],
  },
  {
    key: "departments",
    tab: "Departments",
    pk: "id",
    fields: [
      { prop: "id", header: "ID", kind: "int" },
      { prop: "name", header: "Department", kind: "string" },
      { prop: "description", header: "Description", kind: "string" },
      { prop: "courses", header: "Courses", kind: "string", display: true },
    ],
    legacyHeaders: ["Department", "Description", "Courses"],
  },
  {
    key: "courses",
    tab: "Courses",
    pk: "id",
    fields: [
      { prop: "id", header: "ID", kind: "int" },
      { prop: "name", header: "Course", kind: "string" },
      { prop: "category", header: "Category", kind: "string" },
      { prop: "departmentId", header: "DepartmentId", kind: "nullable-int" },
      { prop: "departmentName", header: "Department", kind: "string", display: true },
      { prop: "semesters", header: "Semesters", kind: "int", defaultValue: () => 6 },
      { prop: "subjectCount", header: "Subjects", kind: "int", display: true },
      { prop: "description", header: "Description", kind: "string" },
    ],
    legacyHeaders: ["Course", "Category", "Department", "Semesters", "Subjects"],
  },
  {
    key: "subjects",
    tab: "Subjects",
    pk: "id",
    fields: [
      { prop: "id", header: "ID", kind: "int" },
      { prop: "name", header: "Subject", kind: "string" },
      { prop: "courseId", header: "CourseId", kind: "int" },
      { prop: "courseName", header: "Course", kind: "string", display: true },
      { prop: "semester", header: "Semester", kind: "int" },
      { prop: "teacher", header: "Teacher", kind: "string", display: true },
      { prop: "code", header: "Code", kind: "string" },
    ],
    legacyHeaders: ["Subject", "Course", "Semester", "Teacher"],
  },
  {
    key: "materials",
    tab: "Materials",
    pk: "id",
    fields: [
      { prop: "id", header: "ID", kind: "int" },
      { prop: "title", header: "Title", kind: "string" },
      { prop: "kind", header: "Kind", kind: "string" },
      { prop: "courseId", header: "CourseId", kind: "nullable-int" },
      { prop: "subjectId", header: "SubjectId", kind: "nullable-int" },
      { prop: "semester", header: "Semester", kind: "nullable-int" },
      { prop: "blobKey", header: "BlobKey", kind: "nullable-string" },
      { prop: "fileName", header: "FileName", kind: "nullable-string" },
      { prop: "externalUrl", header: "ExternalUrl", kind: "nullable-string" },
      { prop: "uploadedBy", header: "UploadedBy", kind: "nullable-int" },
      { prop: "createdAt", header: "CreatedAt", kind: "date", defaultValue: now },
    ],
  },
  {
    key: "marks",
    tab: "Marks",
    pk: "id",
    fields: [
      { prop: "id", header: "ID", kind: "int" },
      { prop: "studentId", header: "StudentId", kind: "int" },
      { prop: "studentName", header: "Student", kind: "string", display: true },
      { prop: "subjectId", header: "SubjectId", kind: "int" },
      { prop: "subjectName", header: "Subject", kind: "string", display: true },
      { prop: "internal", header: "Internal (out of 20)", kind: "nullable-number" },
      { prop: "external", header: "External (out of 80)", kind: "nullable-number" },
      { prop: "total", header: "Total", kind: "nullable-number", display: true },
      { prop: "status", header: "Status", kind: "string", display: true },
      { prop: "updatedBy", header: "UpdatedBy", kind: "nullable-int" },
      { prop: "updatedAt", header: "UpdatedAt", kind: "date", defaultValue: now },
    ],
    legacyHeaders: [
      "Student",
      "Subject",
      "Internal (out of 20)",
      "External (out of 80)",
      "Total",
      "Status",
    ],
  },
  {
    key: "announcements",
    tab: "Announcements",
    pk: "id",
    fields: [
      { prop: "id", header: "ID", kind: "int" },
      { prop: "title", header: "Title", kind: "string" },
      { prop: "body", header: "Body", kind: "string" },
      { prop: "audience", header: "Audience", kind: "string" },
      { prop: "pinned", header: "Pinned", kind: "int01", defaultValue: () => 0 },
      { prop: "createdBy", header: "CreatedBy", kind: "nullable-int" },
      { prop: "createdAt", header: "Date", kind: "date", defaultValue: now },
    ],
    legacyHeaders: ["Title", "Body", "Audience", "Date"],
  },
  {
    key: "events",
    tab: "Events",
    pk: "id",
    fields: [
      { prop: "id", header: "ID", kind: "int" },
      { prop: "title", header: "Event", kind: "string" },
      { prop: "eventDate", header: "Date", kind: "string" },
      { prop: "venue", header: "Venue", kind: "string" },
      { prop: "description", header: "Description", kind: "string" },
      { prop: "category", header: "Category", kind: "string", defaultValue: () => "General" },
      { prop: "imageBlobKey", header: "ImageBlobKey", kind: "nullable-string" },
      { prop: "createdAt", header: "CreatedAt", kind: "date", defaultValue: now },
    ],
    legacyHeaders: ["Event", "Date", "Venue", "Description"],
  },
  {
    key: "activities",
    tab: "Activities",
    pk: "id",
    fields: [
      { prop: "id", header: "ID", kind: "int" },
      { prop: "kind", header: "Kind", kind: "string" },
      { prop: "title", header: "Title", kind: "string" },
      { prop: "activityDate", header: "Date", kind: "nullable-string" },
      { prop: "description", header: "Description", kind: "string" },
      { prop: "achievement", header: "Achievement", kind: "string" },
      { prop: "createdAt", header: "CreatedAt", kind: "date", defaultValue: now },
    ],
  },
  {
    key: "enquiries",
    tab: "Enquiries",
    pk: "id",
    fields: [
      { prop: "id", header: "ID", kind: "int" },
      { prop: "name", header: "Name", kind: "string" },
      { prop: "phone", header: "Phone", kind: "string" },
      { prop: "email", header: "Email", kind: "string" },
      { prop: "message", header: "Message", kind: "string" },
      { prop: "handled", header: "Handled", kind: "int01", defaultValue: () => 0 },
      { prop: "createdAt", header: "CreatedAt", kind: "date", defaultValue: now },
    ],
  },
  {
    key: "settings",
    tab: "Settings",
    pk: "key",
    fields: [
      { prop: "key", header: "Setting", kind: "string" },
      { prop: "value", header: "Value", kind: "string" },
    ],
  },
];

export function tableDef(key: string): TableDef {
  const def = TABLE_DEFS.find((d) => d.key === key);
  if (!def) throw new Error(`Unknown Sheets table: ${key}`);
  return def;
}

export function canonicalHeaders(def: TableDef): string[] {
  return def.fields.map((f) => f.header);
}

/** Human labels in the old Settings tab mapped to database keys. */
export const SETTINGS_LABEL_ALIASES: Record<string, string> = {
  "Assessment note": "assessment_note",
};

function parseCell(kind: FieldKind, cell: string | undefined): unknown {
  const s = cell ?? "";
  switch (kind) {
    case "int": {
      const n = Number.parseInt(s, 10);
      return Number.isNaN(n) ? 0 : n;
    }
    case "number": {
      const n = Number.parseFloat(s);
      return Number.isNaN(n) ? 0 : n;
    }
    case "int01":
      return s === "1" || s.toLowerCase() === "true" ? 1 : 0;
    case "date": {
      if (!s) return new Date(0);
      const d = new Date(s);
      return Number.isNaN(d.getTime()) ? new Date(0) : d;
    }
    case "nullable-int": {
      if (!s) return null;
      const n = Number.parseInt(s, 10);
      return Number.isNaN(n) ? null : n;
    }
    case "nullable-number": {
      if (!s) return null;
      const n = Number.parseFloat(s);
      return Number.isNaN(n) ? null : n;
    }
    case "nullable-string":
      return s === "" ? null : s;
    case "nullable-date": {
      if (!s) return null;
      const d = new Date(s);
      return Number.isNaN(d.getTime()) ? null : d;
    }
    case "string":
    default:
      return s;
  }
}

export function formatCell(kind: FieldKind, value: unknown): string {
  if (value === null || value === undefined) return "";
  switch (kind) {
    case "int":
    case "number":
    case "nullable-int":
    case "nullable-number":
      return String(value);
    case "int01":
      return value === 1 || value === true ? "1" : "0";
    case "date":
    case "nullable-date":
      return value instanceof Date ? value.toISOString() : String(value);
    case "string":
    case "nullable-string":
    default:
      return String(value);
  }
}

/**
 * Convert one Sheet row (string cells, aligned with `headers`) into a typed
 * record. `headers` is the tab's actual header row; columns not in the
 * table definition are ignored. Display fields are included when a
 * resolver supplies them — otherwise they read as "".
 */
export function rowToRecord(
  def: TableDef,
  headers: string[],
  row: string[],
  display: Record<string, string> = {},
): Record<string, unknown> {
  const record: Record<string, unknown> = {};
  for (const field of def.fields) {
    if (field.display) {
      record[field.prop] = display[field.prop] ?? "";
      continue;
    }
    const idx = headers.indexOf(field.header);
    record[field.prop] = parseCell(field.kind, idx >= 0 ? row[idx] : undefined);
  }
  return record;
}

/**
 * Convert a typed record into a Sheet row aligned with `headers`
 * (the tab's canonical headers). Display values come from `display`.
 * Missing fields fall back to their default, then "".
 */
export function recordToRow(
  def: TableDef,
  headers: string[],
  record: Record<string, unknown>,
  display: Record<string, string> = {},
): string[] {
  return headers.map((header) => {
    const field = def.fields.find((f) => f.header === header);
    if (!field) return "";
    if (field.display) return display[field.prop] ?? "";
    let value = record[field.prop];
    if ((value === null || value === undefined) && field.defaultValue) {
      value = field.defaultValue();
    }
    return formatCell(field.kind, value);
  });
}

/** Headers equal (ignoring trailing empty cells)? */
export function headersMatch(a: string[], b: string[]): boolean {
  const trim = (xs: string[]): string[] => {
    const out = [...xs];
    while (out.length > 0 && out[out.length - 1] === "") out.pop();
    return out;
  };
  const x = trim(a);
  const y = trim(b);
  return x.length === y.length && x.every((v, i) => v === y[i]);
}
