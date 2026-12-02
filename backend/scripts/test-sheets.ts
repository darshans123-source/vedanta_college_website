// Unit + service tests for the Google Sheets database layer.
//
// Uses an in-memory fake SheetsClient — NEVER touches the real workbook.
// Run:  bun backend/scripts/test-sheets.ts
// Exit code 0 when every check passes.
//
// Coverage:
//   1. Row mapping round-trips for every table (record -> row -> record).
//   2. Legacy tab migration (old human headers -> canonical, IDs backfilled).
//   3. Legacy Students import into Users (passwords cannot be imported).
//   4. The full service layer (seed, setupAdmin, login, dashboards,
//      saveMark incl. over-max rejection, settings, mirrors) running on
//      the Sheets-backed handle — same calls the Express routes make.

import { hashPassword } from "../src/auth";
import { buildSheetsHandle, SheetsStore } from "../src/sheets-db";
import type { SheetsClient } from "../src/sheets-client";
import * as schemas from "../src/schemas";
import * as services from "../src/services";
import {
  canonicalHeaders,
  recordToRow,
  rowToRecord,
  TABLE_DEFS,
  tableDef,
} from "../src/sheets-map";

// ---------------------------------------------------------------------------
// Fake Sheets client (in-memory tabs)
// ---------------------------------------------------------------------------

class FakeSheetsClient implements SheetsClient {
  tabs = new Map<string, string[][]>();

  private tabOf(range: string): string {
    const bang = range.indexOf("!");
    const raw = bang >= 0 ? range.slice(0, bang) : range;
    return raw.replace(/^'|'$/g, "").replace(/''/g, "'");
  }

  /** Parse an A1 range into 1-based [row, col] corners. */
  private static parseRange(range: string): { r1: number; c1: number; r2: number; c2: number } {
    const bang = range.indexOf("!");
    const rest = bang >= 0 ? range.slice(bang + 1) : "A1";
    const m = /^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/.exec(rest);
    if (!m) throw new Error(`FakeSheetsClient: unparseable range ${range}`);
    const col = (s: string): number => {
      let n = 0;
      for (const ch of s) n = n * 26 + (ch.charCodeAt(0) - 64);
      return n;
    };
    return {
      r1: Number(m[2]),
      c1: col(m[1]),
      r2: m[4] ? Number(m[4]) : Number(m[2]),
      c2: m[3] ? col(m[3]) : col(m[1]),
    };
  }

  async listSheets(): Promise<string[]> {
    return [...this.tabs.keys()];
  }

  async getValues(range: string): Promise<string[][]> {
    const tab = this.tabOf(range);
    const rows = (this.tabs.get(tab) ?? []).map((r) => [...r]);
    // The real API omits trailing empty rows.
    let end = rows.length;
    while (end > 0 && rows[end - 1].every((c) => c === "")) end -= 1;
    return rows.slice(0, end);
  }

  /**
   * Faithful to the real API: overwrites ONLY the cells in the given
   * rectangle (starting at the range's top-left cell). Cells outside it
   * — including trailing rows below a shorter rewrite — are left alone.
   * That is exactly the behaviour that used to resurrect deleted rows.
   */
  async updateValues(range: string, values: string[][]): Promise<void> {
    const tab = this.tabOf(range);
    const { r1, c1 } = FakeSheetsClient.parseRange(range);
    const rows = this.tabs.get(tab) ?? [];
    values.forEach((vrow, i) => {
      const ri = r1 - 1 + i;
      while (rows.length <= ri) rows.push([]);
      const row = rows[ri];
      vrow.forEach((cell, j) => {
        const ci = c1 - 1 + j;
        while (row.length <= ci) row.push("");
        row[ci] = cell;
      });
    });
    this.tabs.set(tab, rows);
  }

  async clearValues(range: string): Promise<void> {
    const tab = this.tabOf(range);
    const { r1, c1, r2, c2 } = FakeSheetsClient.parseRange(range);
    const rows = this.tabs.get(tab) ?? [];
    for (let ri = r1 - 1; ri <= r2 - 1 && ri < rows.length; ri += 1) {
      const row = rows[ri];
      for (let ci = c1 - 1; ci <= c2 - 1 && ci < row.length; ci += 1) row[ci] = "";
    }
    this.tabs.set(tab, rows);
  }

  async appendValues(range: string, values: string[][]): Promise<void> {
    const tab = this.tabOf(range);
    const rows = this.tabs.get(tab) ?? [];
    rows.push(...values.map((r) => [...r]));
    this.tabs.set(tab, rows);
  }

  async batchUpdateValues(data: { range: string; values: string[][] }[]): Promise<void> {
    for (const d of data) await this.updateValues(d.range, d.values);
  }

  async addSheet(title: string): Promise<void> {
    if (!this.tabs.has(title)) this.tabs.set(title, []);
  }
}

// ---------------------------------------------------------------------------
// Tiny check harness
// ---------------------------------------------------------------------------

const passed: string[] = [];
const failed: string[] = [];
function check(name: string, cond: boolean, extra = ""): void {
  (cond ? passed : failed).push(name);
  console.log(`${cond ? "PASS" : "FAIL"} ${name}${cond || !extra ? "" : ` :: ${extra}`}`);
}

// ---------------------------------------------------------------------------
// 1. Row-mapping round-trips (pure functions, no client)
// ---------------------------------------------------------------------------

for (const def of TABLE_DEFS) {
  const sample: Record<string, unknown> = {};
  for (const f of def.fields) {
    if (f.display) continue;
    switch (f.kind) {
      case "int":
        sample[f.prop] = 3;
        break;
      case "int01":
        sample[f.prop] = 1;
        break;
      case "number":
        sample[f.prop] = 1.5;
        break;
      case "nullable-int":
        sample[f.prop] = 2;
        break;
      case "nullable-number":
        sample[f.prop] = 17.5;
        break;
      case "nullable-string":
        sample[f.prop] = "x";
        break;
      case "nullable-date":
        sample[f.prop] = new Date("2026-01-02T03:04:05.000Z");
        break;
      case "date":
        sample[f.prop] = new Date("2026-01-02T03:04:05.000Z");
        break;
      default:
        sample[f.prop] = "hello";
        break;
    }
  }
  if (def.key === "settings") {
    sample.key = "about";
    sample.value = "About text";
  }
  if (def.key === "sessions") sample.token = "tok123";
  const headers = canonicalHeaders(def);
  const row = recordToRow(def, headers, sample);
  const back = rowToRecord(def, headers, row);
  const keys = def.fields.filter((f) => !f.display).map((f) => f.prop);
  const ok = keys.every((k) => {
    const a = sample[k];
    const b = back[k];
    if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
    return a === b;
  });
  check(`row round-trip: ${def.key}`, ok, JSON.stringify({ sample, back }));
}

// ---------------------------------------------------------------------------
// 2. Legacy workbook -> Sheets handle (migration + import)
// ---------------------------------------------------------------------------

process.env.UPLOADS_DIR = "/tmp/vedantha-sheets-test-uploads";

const fake = new FakeSheetsClient();
// Legacy tabs exactly as the real workbook looked on 2026-11-30.
fake.tabs.set("Students", [
  ["Name", "Email", "Phone", "Course", "Semester", "Status"],
  ["DARSHAN S", "nit43321@gmail.com", "916362153234", "PU Science", "2", "active"],
]);
fake.tabs.set("Staff", [
  ["Name", "Department", "Role", "Status"],
  ["darshan", "Science (PU)", "staff", "active"],
]);
fake.tabs.set("Courses", [
  ["Course", "Category", "Department", "Semesters", "Subjects"],
  ["PU Science", "PU", "Science (PU)", "4", "0"],
  ["PU Commerce", "PU", "Commerce", "4", "0"],
  ["BCA", "Degree", "Computer Applications", "6", "0"],
  ["B.Com", "Degree", "Commerce", "6", "0"],
  ["BBA", "Degree", "Business Administration", "6", "0"],
  ["BA", "Degree", "Arts & Humanities", "6", "0"],
]);
fake.tabs.set("Subjects", [["Subject", "Course", "Semester", "Teacher"]]);
fake.tabs.set("Marks", [
  ["Student", "Subject", "Internal (out of 20)", "External (out of 80)", "Total", "Status"],
]);
fake.tabs.set("Announcements", [
  ["Title", "Body", "Audience", "Date"],
  ["Hello", "Hello", "all", "2026-11-29"],
]);
fake.tabs.set("Events", [["Event", "Date", "Venue", "Description"]]);
fake.tabs.set("Departments", [
  ["Department", "Description", "Courses"],
  ["Science (PU)", "Pre-University Science stream.", "PU Science"],
  ["Commerce", "Pre-University and degree Commerce programmes.", "PU Commerce, B.Com"],
  ["Computer Applications", "Bachelor of Computer Applications (BCA) programme.", "BCA"],
  ["Business Administration", "Bachelor of Business Administration (BBA) programme.", "BBA"],
  ["Arts & Humanities", "Bachelor of Arts (BA) programme.", "BA"],
]);
fake.tabs.set("Settings", [
  ["Setting", "Value"],
  ["Assessment", "80 + 20 (Internal 20 + External 80)"],
  ["Assessment note", "Subject to college confirmation"],
  ["College", "Vedantha College, Raichur"],
  ["Phone", "074068 39000"],
  ["Hours", "Mon-Sat 9 AM - 7 PM, Sun closed"],
]);

const h = await buildSheetsHandle(fake);
const store = new SheetsStore(fake);
// (store is only used for direct table reads in checks below)

check(
  "all 12 table tabs exist after ensure (+ Students/Staff mirrors)",
  TABLE_DEFS.every((d) => fake.tabs.has(d.tab)) && fake.tabs.size === 14,
  [...fake.tabs.keys()].join(","),
);
check(
  "Departments tab migrated to canonical headers",
  JSON.stringify((fake.tabs.get("Departments") ?? [])[0]) ===
    JSON.stringify(canonicalHeaders(tableDef("departments"))),
);
check(
  "Courses tab migrated to canonical headers",
  JSON.stringify((fake.tabs.get("Courses") ?? [])[0]) ===
    JSON.stringify(canonicalHeaders(tableDef("courses"))),
);

const ctx = { h, storage: (await import("../src/storage")).getStorage() };
const req = <N extends keyof typeof schemas.requestSchemas>(
  name: N,
  body: unknown,
): schemas.ActionRequest<N> => {
  const parsed = schemas.requestSchemas[name].safeParse(body);
  if (!parsed.success) throw new Error(`bad test request for ${name}: ${parsed.error.message}`);
  return parsed.data as schemas.ActionRequest<N>;
};

// Public site on the migrated workbook
const site = await services.getPublicSite(ctx, req("getPublicSite", {}));
check("site: 6 courses", site.courses.length === 6, JSON.stringify(site.courses.length));
check("site: 5 departments", site.departments.length === 5);
check("site: 80+20 settings", site.settings.externalMax === 80 && site.settings.internalMax === 20);
check(
  "site: assessment note from legacy label",
  site.settings.assessmentNote === "Subject to college confirmation",
);
check("site: 1 imported student", site.counts.students === 1, JSON.stringify(site.counts));
check("site: announcement Hello present", site.announcements.length === 1);
check("site: admin setup required", site.adminSetupRequired === true);
check(
  "site: course department names resolved",
  site.courses.find((c) => c.name === "BCA")?.departmentName === "Computer Applications",
);

// Seed is a no-op on the pre-populated workbook
const seed = await services.seedPlatform(ctx, req("seedPlatform", {}));
check("seed: already initialised", seed.seeded === false);

// Legacy student imported into Users (no password — cannot log in yet)
const users = await store.load(tableDef("users"));
const imported = users.find((u) => u.email === "nit43321@gmail.com");
check("legacy student imported into Users", Boolean(imported));
check(
  "imported student has course + semester",
  imported?.courseId === 1 && imported?.semester === 2,
  JSON.stringify(imported),
);
check("imported student has no password hash", imported?.passwordHash === "");
// Staff row has no email, so it is NOT imported (admin creates it instead)
check("staff without email not imported", users.length === 1, JSON.stringify(users.length));

// ---------------------------------------------------------------------------
// 3. Service flow on Sheets: admin setup, login, staff/student, marks
// ---------------------------------------------------------------------------

const admin = await services.setupAdmin(
  ctx,
  req("setupAdmin", { name: "DARSHAN", email: "admin@example.com", password: "adminpass123" }),
);
check("setupAdmin creates admin", admin.user.role === "admin");
const ADMIN = admin.token;
try {
  await services.setupAdmin(
    ctx,
    req("setupAdmin", { name: "Second", email: "a2@example.com", password: "adminpass123" }),
  );
  check("setupAdmin refuses second admin", false);
} catch {
  check("setupAdmin refuses second admin", true);
}
try {
  await services.login(ctx, req("login", { email: "admin@example.com", password: "wrong" }));
  check("login wrong password rejected", false);
} catch (e) {
  check("login wrong password rejected", (e as Error).message.includes("incorrect"));
}
const logged = await services.login(
  ctx,
  req("login", { email: "admin@example.com", password: "adminpass123" }),
);
check("login correct password works", logged.user.email === "admin@example.com");

// Admin creates a subject, a staff member and a student
const subj = await services.saveSubject(
  ctx,
  req("saveSubject", { token: ADMIN, courseId: 3, semester: 1, name: "Data Structures", code: "BCA-101" }),
);
check("saveSubject on Sheets", Boolean(subj.id));
const staff = await services.saveUser(
  ctx,
  req("saveUser", {
    token: ADMIN,
    role: "staff",
    name: "Staff One",
    email: "staff@example.com",
    password: "staffpass1",
    departmentId: 3,
    qualification: "M.Sc",
  }),
);
check("saveUser staff on Sheets", Boolean(staff.id));
// Staff mirror tab gained the row
const staffTab = await fake.getValues("Staff!A1:Z1000");
check(
  "Staff mirror tab has the new staff row",
  staffTab.some((r) => r.includes("staff@example.com")),
  JSON.stringify(staffTab),
);
const student = await services.saveUser(
  ctx,
  req("saveUser", {
    token: ADMIN,
    role: "student",
    name: "Student One",
    email: "student@example.com",
    password: "studpass1",
    courseId: 3,
    semester: 1,
  }),
);
check("saveUser student on Sheets", Boolean(student.id));
const studentsTab = await fake.getValues("Students!A1:Z1000");
check(
  "Students mirror tab has the new student row",
  studentsTab.some((r) => r.includes("student@example.com")),
  JSON.stringify(studentsTab),
);

// Staff login + saveMark (over-max rejected, valid accepted)
const staffLogin = await services.login(
  ctx,
  req("login", { email: "staff@example.com", password: "staffpass1" }),
);
const STAFF = staffLogin.token;
try {
  await services.saveMark(
    ctx,
    req("saveMark", { token: STAFF, studentId: student.id, subjectId: subj.id, internal: 25, external: 70 }),
  );
  check("saveMark over-max internal rejected", false);
} catch (e) {
  check("saveMark over-max internal rejected", (e as Error).message.includes("20"));
}
await services.saveMark(
  ctx,
  req("saveMark", { token: STAFF, studentId: student.id, subjectId: subj.id, internal: 17, external: 68 }),
);
check("saveMark valid accepted", true);

// Student login + dashboard shows the mark
const studentLogin = await services.login(
  ctx,
  req("login", { email: "student@example.com", password: "studpass1" }),
);
const dash = await services.getStudentDashboard(
  ctx,
  req("getStudentDashboard", { token: studentLogin.token }),
);
check(
  "student dashboard shows mark 17/68",
  dash.marks.length === 1 && dash.marks[0]?.internal === 17 && dash.marks[0]?.external === 68,
  JSON.stringify(dash.marks),
);
try {
  await services.getStudentDashboard(ctx, req("getStudentDashboard", { token: ADMIN }));
  check("student dashboard rejects admin", false);
} catch {
  check("student dashboard rejects admin", true);
}
try {
  await services.saveMark(
    ctx,
    req("saveMark", { token: studentLogin.token, studentId: student.id, subjectId: subj.id, internal: 10, external: 10 }),
  );
  check("saveMark rejects student role", false);
} catch {
  check("saveMark rejects student role", true);
}

// Settings + drive link round-trip through onConflict paths
await services.saveSettings(
  ctx,
  req("saveSettings", {
    token: ADMIN,
    about: "About text",
    vision: "V",
    mission: "M",
    externalMax: 80,
    internalMax: 20,
    assessmentNote: "Note",
  }),
);
await services.saveDriveLink(
  ctx,
  req("saveDriveLink", { token: ADMIN, driveLink: "https://drive.google.com/drive/folders/test" }),
);
const site2 = await services.getPublicSite(ctx, req("getPublicSite", {}));
check(
  "settings + drive link persisted on Sheets",
  site2.settings.about === "About text" &&
    site2.settings.driveLink === "https://drive.google.com/drive/folders/test",
);

// Announcements + password change + logout
const ann = await services.saveAnnouncement(
  ctx,
  req("saveAnnouncement", { token: ADMIN, title: "Hi", body: "Welcome", audience: "all", pinned: true }),
);
check("saveAnnouncement on Sheets", Boolean(ann.id));
await services.changePassword(
  ctx,
  req("changePassword", { token: studentLogin.token, currentPassword: "studpass1", newPassword: "studpass2" }),
);
const relogin = await services.login(
  ctx,
  req("login", { email: "student@example.com", password: "studpass2" }),
);
check("login with changed password", Boolean(relogin.token));
await services.logout(ctx, req("logout", { token: relogin.token }));
try {
  await services.me(ctx, req("me", { token: relogin.token }));
  check("me after logout fails", false);
} catch {
  check("me after logout fails", true);
}

// Passwords are stored as salt:hash, never plaintext
// (clear the test store's cache — writes went through the handle's store)
store.beginRequest();
const storedUsers = await store.load(tableDef("users"));
check(
  "no plaintext passwords in Users tab",
  storedUsers.every((u) => {
    const hash = String(u.passwordHash ?? "");
    return hash === "" || /^[0-9a-f]{32}:[0-9a-f]{64}$/.test(hash);
  }),
  JSON.stringify(storedUsers.map((u) => u.passwordHash)),
);

// hashPassword/verifyPassword round-trip sanity (auth.ts unchanged)
const hp = await hashPassword("secret-123");
const { verifyPassword } = await import("../src/auth");
check("PBKDF2 verify round-trip", await verifyPassword("secret-123", hp));

// ---------------------------------------------------------------------------
// 5. Cross-request cache (60s TTL; users/sessions always fresh)
// ---------------------------------------------------------------------------

class CountingFake extends FakeSheetsClient {
  reads = new Map<string, number>();
  override async getValues(range: string): Promise<string[][]> {
    const bang = range.indexOf("!");
    const tab = (bang >= 0 ? range.slice(0, bang) : range)
      .replace(/^'|'$/g, "")
      .replace(/''/g, "'");
    this.reads.set(tab, (this.reads.get(tab) ?? 0) + 1);
    return super.getValues(range);
  }
  readsOf(tab: string): number {
    return this.reads.get(tab) ?? 0;
  }
}

const fake2 = new CountingFake();
const h2 = await buildSheetsHandle(fake2);
const ctx2 = { h: h2, storage: (await import("../src/storage")).getStorage() };
const req2 = <N extends keyof typeof schemas.requestSchemas>(
  name: N,
  body: unknown,
): schemas.ActionRequest<N> => {
  const parsed = schemas.requestSchemas[name].safeParse(body);
  if (!parsed.success) throw new Error(`bad test request for ${name}: ${parsed.error.message}`);
  return parsed.data as schemas.ActionRequest<N>;
};
const seed2 = await services.seedPlatform(ctx2, req2("seedPlatform", {}));
check("cache setup: seed creates structure", seed2.seeded === true);

// First public-site load reads every tab; the second (new request)
// must not re-read the non-auth tabs.
h2.beginRequest?.();
await services.getPublicSite(ctx2, req2("getPublicSite", {}));
const deptReads1 = fake2.readsOf("Departments");
const courseReads1 = fake2.readsOf("Courses");
check("cache: first site load reads Departments", deptReads1 >= 1, String(deptReads1));
h2.beginRequest?.();
await services.getPublicSite(ctx2, req2("getPublicSite", {}));
check(
  "cache: second site load re-reads no non-auth tab",
  fake2.readsOf("Departments") === deptReads1 && fake2.readsOf("Courses") === courseReads1,
  `Departments ${deptReads1}->${fake2.readsOf("Departments")}, Courses ${courseReads1}->${fake2.readsOf("Courses")}`,
);
// But the Users tab (auth) is re-read on every request.
check(
  "cache: Users tab re-read on every request (auth never stale)",
  fake2.readsOf("Users") >= 2,
  String(fake2.readsOf("Users")),
);

// A write invalidates: a new announcement shows up on the next load.
const admin2 = await services.setupAdmin(
  ctx2,
  req2("setupAdmin", { name: "ADMIN", email: "admin2@example.com", password: "adminpass123" }),
);
await services.saveAnnouncement(
  ctx2,
  req2("saveAnnouncement", { token: admin2.token, title: "Cache test", body: "Cache body", audience: "all", pinned: false }),
);
h2.beginRequest?.();
const site3 = await services.getPublicSite(ctx2, req2("getPublicSite", {}));
check(
  "cache: announcement saved after caching is visible immediately",
  site3.announcements.some((a) => a.title === "Cache test"),
  JSON.stringify(site3.announcements.map((a) => a.title)),
);

// A password change takes effect on the next login (users never cached).
const stu2 = await services.saveUser(
  ctx2,
  req2("saveUser", { token: admin2.token, role: "student", name: "Cache Stu", email: "cachestu@example.com", password: "pass12345", courseId: 3, semester: 1 }),
);
const stuLogin = await services.login(ctx2, req2("login", { email: "cachestu@example.com", password: "pass12345" }));
await services.changePassword(
  ctx2,
  req2("changePassword", { token: stuLogin.token, currentPassword: "pass12345", newPassword: "pass67890" }),
);
try {
  await services.login(ctx2, req2("login", { email: "cachestu@example.com", password: "pass12345" }));
  check("cache: old password rejected right after change", false);
} catch {
  check("cache: old password rejected right after change", true);
}
const relog2 = await services.login(ctx2, req2("login", { email: "cachestu@example.com", password: "pass67890" }));
check("cache: new password works right after change", Boolean(relog2.token));

// ---------------------------------------------------------------------------
// 6. Deletes really remove rows (no stale trailing rows after a rewrite)
// ---------------------------------------------------------------------------
// The fake now models the real values.update behaviour: it only
// overwrites the cells it is given, so a rewrite that shrinks a tab
// leaves the old bottom rows behind unless the code clears them.
// These checks FAIL against the old persist() (update-only) and PASS
// with rewriteTab() (write + clear the tail).

const fake3 = new FakeSheetsClient();
const h3 = await buildSheetsHandle(fake3);
const ctx3 = { h: h3, storage: (await import("../src/storage")).getStorage() };
const seed3 = await services.seedPlatform(ctx3, req2("seedPlatform", {}));
check("delete setup: seed creates structure", seed3.seeded === true);
const admin3 = await services.setupAdmin(
  ctx3,
  req2("setupAdmin", { name: "ADMIN", email: "admin3@example.com", password: "adminpass123" }),
);

// Two announcements, delete one: the tab must hold exactly the survivor.
const annA = await services.saveAnnouncement(
  ctx3,
  req2("saveAnnouncement", { token: admin3.token, title: "Keep me", body: "first", audience: "all", pinned: false }),
);
const annB = await services.saveAnnouncement(
  ctx3,
  req2("saveAnnouncement", { token: admin3.token, title: "Delete me", body: "second", audience: "all", pinned: false }),
);
await services.deleteAnnouncement(ctx3, req2("deleteAnnouncement", { token: admin3.token, id: annB.id }));
const annTab1 = await fake3.getValues("Announcements!A1:Z1000");
check(
  "delete: tab holds exactly the surviving announcement (no stale row)",
  annTab1.length === 2 && annTab1[1][1] === "Keep me",
  JSON.stringify(annTab1.map((r) => r[1])),
);
h3.beginRequest?.();
const siteAfterDel = await services.getPublicSite(ctx3, req2("getPublicSite", {}));
check(
  "delete: public site shows exactly the surviving announcement",
  siteAfterDel.announcements.length === 1 && siteAfterDel.announcements[0].title === "Keep me",
  JSON.stringify(siteAfterDel.announcements.map((a) => a.title)),
);

// Delete the last one: the tab must be headers only.
await services.deleteAnnouncement(ctx3, req2("deleteAnnouncement", { token: admin3.token, id: annA.id }));
const annTab2 = await fake3.getValues("Announcements!A1:Z1000");
check(
  "delete: deleting the last row leaves the tab header-only",
  annTab2.length === 1,
  JSON.stringify(annTab2.map((r) => r[0])),
);
h3.beginRequest?.();
const siteAfterDelAll = await services.getPublicSite(ctx3, req2("getPublicSite", {}));
check(
  "delete: public site shows no announcements after deleting the last",
  siteAfterDelAll.announcements.length === 0,
  String(siteAfterDelAll.announcements.length),
);

// Same shrink on a second table (events) via the service layer.
const evA = await services.saveEvent(
  ctx3,
  req2("saveEvent", { token: admin3.token, title: "Keep event", category: "General", eventDate: "2026-12-10", venue: "Hall", description: "first" }),
);
const evB = await services.saveEvent(
  ctx3,
  req2("saveEvent", { token: admin3.token, title: "Drop event", category: "General", eventDate: "2026-12-11", venue: "Hall", description: "second" }),
);
await services.deleteEvent(ctx3, req2("deleteEvent", { token: admin3.token, id: evB.id }));
const evTab = await fake3.getValues("Events!A1:Z1000");
check(
  "delete: events tab holds exactly the surviving event (no stale row)",
  evTab.length === 2 && evTab[1][1] === "Keep event",
  JSON.stringify(evTab.map((r) => r[1])),
);
void evA;

// Deleting a user removes the Users row AND its Staff mirror row.
await services.saveUser(
  ctx3,
  req2("saveUser", { token: admin3.token, role: "staff", name: "Delete Me Staff", email: "delstaff@example.com", password: "pass12345", departmentId: 1 }),
);
const staffTabBefore = await fake3.getValues("Staff!A1:Z1000");
check(
  "delete setup: staff mirror holds the new staff row",
  staffTabBefore.some((r) => r[0] === "Delete Me Staff"),
  JSON.stringify(staffTabBefore.map((r) => r[0])),
);
h3.beginRequest?.();
const adminOverview = await services.getAdminOverview(ctx3, req2("getAdminOverview", { token: admin3.token }));
const delStaff = (adminOverview.users as { id: number; email: string }[]).find(
  (u) => u.email === "delstaff@example.com",
);
if (!delStaff) {
  check("delete: staff user exists before delete", false);
} else {
  await services.deleteUser(ctx3, req2("deleteUser", { token: admin3.token, id: delStaff.id }));
  const usersTab = await fake3.getValues("Users!A1:Z1000");
  check(
    "delete: Users tab has no row for the deleted staff member",
    !usersTab.some((r) => r.includes("delstaff@example.com")),
    JSON.stringify(usersTab.map((r) => r[3])),
  );
  const staffTabAfter = await fake3.getValues("Staff!A1:Z1000");
  check(
    "delete: Staff mirror has no row for the deleted staff member",
    !staffTabAfter.some((r) => r[0] === "Delete Me Staff"),
    JSON.stringify(staffTabAfter.map((r) => r[0])),
  );
}

// ---------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------

console.log(`\n${passed.length} passed, ${failed.length} failed`);
if (failed.length > 0) {
  console.log("FAILED:", failed);
  process.exit(1);
}
