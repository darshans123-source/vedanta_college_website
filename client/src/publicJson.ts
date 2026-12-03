// Public site data from GitHub JSON (GitHub Pages), not from the Sheet API.
//
// Why: Google Sheets allows ~300 reads/min per service account, so the
// public site crashed under load. The admin edits in the Google Sheet,
// "Publish Data → Sync to GitHub" (Apps Script) publishes the 9 public
// tabs as JSON files to the repo root, and GitHub Pages serves them as
// static files — students only download static JSON, no quota at view time.
//
// The JSON files are the Sheet's raw rows (Row 1 headers as keys), except
// settings.json which is one flat {Setting: Value} object. This module
// normalizes those rows into the exact shapes the pages already use
// (PublicSiteData), including the joins the backend used to do
// (department/course/subject names, subject counts per course).
//
// What is NOT in the JSON, deliberately:
//   * faculty / alumni — they come from the Users tab, which is never
//     published (password hashes, emails, phones). In JSON mode they are
//     []. The static 40-person faculty page (client/src/faculty.ts) lives
//     in the artifact preview only and still needs porting into this repo
//     before the Faculty page shows the full list again.
//   * counts.students / counts.staff — also Users-derived; 0 in JSON mode.
//   * adminSetupRequired / adminResetAvailable — false here; the sign-in
//     and register screens fetch the live values from /api/site lazily
//     (see App.tsx), because those screens are low-traffic.
//   * material uploadedByName — Users-derived; "" in JSON mode.
//   * event imageUrl — event images live in storage blobs, not on GitHub;
//     null in JSON mode.
// Downloads still go through the API (api.getMaterialDownload), so a
// file material still downloads even though its listing came from JSON.

import type { PublicSiteData } from "./lib";

/** GitHub Pages root of the existing repo (public). */
export const PUBLIC_JSON_BASE =
  "https://darshans123-source.github.io/vedanta_college_website";

type Row = Record<string, unknown>;

function s(v: unknown): string {
  return typeof v === "string" ? v : v == null ? "" : String(v);
}

function n(v: unknown, fallback: number): number {
  const num = typeof v === "number" ? v : Number(s(v));
  return Number.isFinite(num) ? num : fallback;
}

function ni(v: unknown): number | null {
  const raw = s(v).trim();
  if (raw === "") return null;
  const num = Number(raw);
  return Number.isFinite(num) ? num : null;
}

function b01(v: unknown): boolean {
  return v === true || v === 1 || s(v).trim() === "1";
}

async function fetchJsonFile(file: string): Promise<unknown> {
  const res = await fetch(`${PUBLIC_JSON_BASE}/${file}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`GitHub JSON ${file} answered ${res.status}`);
  return (await res.json()) as unknown;
}

function asRows(value: unknown): Row[] {
  if (!Array.isArray(value)) return [];
  return value.filter((r): r is Row => typeof r === "object" && r !== null);
}

const DEFAULT_ASSESSMENT_NOTE =
  "Assessment structure (80 + 20) is subject to college confirmation.";

/**
 * Assemble PublicSiteData from the already-fetched JSON values.
 * Pure function (no network) so it can be smoke-tested against local files.
 */
export function assemblePublicSite(
  deptRows: Row[],
  courseRows: Row[],
  subjectRows: Row[],
  announcementRows: Row[],
  eventRows: Row[],
  activityRows: Row[],
  materialRows: Row[],
  settingsObj: Row,
): PublicSiteData {

  const departments: PublicSiteData["departments"] = deptRows.map((r) => ({
    id: n(r["ID"], 0),
    name: s(r["Department"]),
    description: s(r["Description"]),
  }));
  const deptName = new Map(departments.map((d) => [d.id, d.name]));

  // Subject counts per course, recomputed from subjects.json the way the
  // backend recomputed them from the subjects table (the Sheet's own
  // "Subjects" column is a stale display value).
  const subjectCount = new Map<number, number>();
  const subjects = subjectRows.map((r) => ({
    id: n(r["ID"], 0),
    courseId: n(r["CourseId"], 0),
    name: s(r["Subject"]),
  }));
  for (const sub of subjects) {
    subjectCount.set(sub.courseId, (subjectCount.get(sub.courseId) ?? 0) + 1);
  }

  const courses: PublicSiteData["courses"] = courseRows.map((r) => {
    const departmentId = ni(r["DepartmentId"]);
    const joinedName = departmentId != null ? deptName.get(departmentId) : undefined;
    return {
      id: n(r["ID"], 0),
      name: s(r["Course"]),
      category: s(r["Category"]) === "PU" ? ("PU" as const) : ("Degree" as const),
      departmentId,
      departmentName: joinedName ?? (s(r["Department"]) || null),
      semesters: n(r["Semesters"], 6),
      description: s(r["Description"]),
      subjectCount: subjectCount.get(n(r["ID"], 0)) ?? 0,
    };
  });
  const courseName = new Map(courses.map((c) => [c.id, c.name]));
  const subjectName = new Map(subjects.map((sub) => [sub.id, sub.name]));

  const announcements: PublicSiteData["announcements"] = announcementRows
    .filter((r) => s(r["Audience"]) === "all")
    .map((r) => ({
      id: n(r["ID"], 0),
      title: s(r["Title"]),
      body: s(r["Body"]),
      audience: "all" as const,
      pinned: b01(r["Pinned"]),
      createdAt: s(r["Date"]),
    }));

  const events: PublicSiteData["events"] = eventRows.map((r) => ({
    id: n(r["ID"], 0),
    title: s(r["Event"]),
    category: s(r["Category"]) || "General",
    eventDate: s(r["Date"]),
    venue: s(r["Venue"]),
    description: s(r["Description"]),
    // Event images live in storage blobs, not on GitHub.
    imageUrl: null,
  }));

  const activities: PublicSiteData["activities"] = activityRows.map((r) => ({
    id: n(r["ID"], 0),
    kind: s(r["Kind"]) === "nss" ? ("nss" as const) : ("sports" as const),
    title: s(r["Title"]),
    activityDate: s(r["Date"]) || null,
    description: s(r["Description"]),
    achievement: s(r["Achievement"]),
  }));

  const materials: PublicSiteData["materials"] = materialRows.map((r) => {
    const courseId = ni(r["CourseId"]);
    const subjectId = ni(r["SubjectId"]);
    const kindRaw = s(r["Kind"]);
    const kind =
      kindRaw === "notes" ||
      kindRaw === "question-paper" ||
      kindRaw === "resource" ||
      kindRaw === "lab"
        ? kindRaw
        : "resource";
    return {
      id: n(r["ID"], 0),
      title: s(r["Title"]),
      kind,
      courseId,
      courseName: courseId != null ? (courseName.get(courseId) ?? null) : null,
      subjectId,
      subjectName: subjectId != null ? (subjectName.get(subjectId) ?? null) : null,
      semester: ni(r["Semester"]),
      fileName: s(r["FileName"]) || null,
      hasFile: r["hasFile"] === true,
      externalUrl: s(r["ExternalUrl"]) || null,
      // Uploader names come from the Users tab, which is never published.
      uploadedByName: "",
      createdAt: s(r["CreatedAt"]),
    };
  });

  const settings: PublicSiteData["settings"] = {
    about: s(settingsObj["about"]),
    vision: s(settingsObj["vision"]),
    mission: s(settingsObj["mission"]),
    externalMax: n(settingsObj["external_max"], 80),
    internalMax: n(settingsObj["internal_max"], 20),
    assessmentNote: s(settingsObj["assessment_note"]) || DEFAULT_ASSESSMENT_NOTE,
    driveLink: s(settingsObj["drive_link"]),
  };

  return {
    settings,
    // Live admin flags come from the API on the sign-in/register screens.
    adminSetupRequired: false,
    adminResetAvailable: false,
    departments,
    courses,
    // Faculty and alumni come from the Users tab — never published.
    faculty: [],
    announcements,
    events,
    activities,
    alumni: [],
    materials,
    counts: {
      students: 0,
      staff: 0,
      alumni: 0,
      courses: courses.length,
      materials: materials.length,
    },
  };
}

/**
 * Load the whole public site from the published GitHub JSON files.
 * One missing file degrades to an empty list for that file only; if
 * every file fails (Pages down / offline) it throws so the app can show
 * its normal "could not load" screen instead of an empty site.
 */
export async function fetchPublicSiteJson(): Promise<PublicSiteData> {
  const files = [
    "departments.json",
    "courses.json",
    "subjects.json",
    "announcements.json",
    "events.json",
    "activities.json",
    "materials.json",
    "settings.json",
  ] as const;
  const settled = await Promise.allSettled(files.map((f) => fetchJsonFile(f)));
  const got = (i: number): unknown => {
    const entry = settled[i];
    return entry !== undefined && entry.status === "fulfilled" ? entry.value : undefined;
  };
  const failed = settled.filter((r) => r.status === "rejected").length;
  if (failed === files.length) {
    throw new Error("Could not reach the published site data. Please check your connection and try again.");
  }
  const settingsRaw = got(7);
  return assemblePublicSite(
    asRows(got(0)),
    asRows(got(1)),
    asRows(got(2)),
    asRows(got(3)),
    asRows(got(4)),
    asRows(got(5)),
    asRows(got(6)),
    settingsRaw && typeof settingsRaw === "object" && settingsRaw !== null
      ? (settingsRaw as Row)
      : {},
  );
}
