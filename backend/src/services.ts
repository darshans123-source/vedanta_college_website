// Service layer: every platform operation, ported 1:1 from the original
// server actions (server/src/actions.ts in the space-sdk version).
//
// Each function takes the database handle + storage and validated arguments
// (validated against backend/src/schemas.ts at the route layer) and returns
// exactly the response shape the client expects. Auth is token-based and
// roles are enforced here, in the same place and with the same rules and
// error messages as before.
//
// The `db` handle is typed `any` (see db.ts): drizzle types its query
// builder per dialect, and this service layer runs unchanged on both SQLite
// (local dev) and Postgres (Supabase). Response shapes are still validated
// by Zod at the route boundary.

import { and, asc, desc, eq, inArray } from "drizzle-orm";
import {
  createSession,
  hashPassword,
  requireRole,
  userForToken,
  verifyPassword,
  type UserRow,
} from "./auth";
import type { DbHandle } from "./db";
import {
  type ActionRequest,
  type ActionResponse,
  activityShape,
  announcementShape,
  courseShape,
  eventShape,
  markShape,
  materialShape,
  settingsShape,
  subjectShape,
  userShape,
} from "./schemas";
import { base64ToBytes, safeFileName, type Storage } from "./storage";
import { z } from "zod";

type Ctx = { h: DbHandle; storage: Storage };

function toUser(u: UserRow): z.infer<typeof userShape> {
  return {
    id: u.id,
    role: u.role,
    name: u.name,
    email: u.email,
    phone: u.phone,
    status: u.status,
    courseId: u.courseId,
    semester: u.semester,
    departmentId: u.departmentId,
    qualification: u.qualification,
    expertise: u.expertise,
    responsibilities: u.responsibilities,
    graduationYear: u.graduationYear,
    profession: u.profession,
    achievement: u.achievement,
  };
}

type SiteSettings = z.infer<typeof settingsShape>;

async function readSettings(h: DbHandle): Promise<SiteSettings> {
  const rows = await h.db.select().from(h.schema.settings);
  const map = new Map<string, string>(rows.map((r: { key: string; value: string }) => [r.key, r.value]));
  return {
    about: map.get("about") ?? "",
    vision: map.get("vision") ?? "",
    mission: map.get("mission") ?? "",
    externalMax: Number(map.get("external_max") ?? "80"),
    internalMax: Number(map.get("internal_max") ?? "20"),
    assessmentNote:
      map.get("assessment_note") ??
      "Assessment structure (80 + 20) is subject to college confirmation.",
    driveLink: map.get("drive_link") ?? "",
  };
}

async function courseRows(h: DbHandle): Promise<z.infer<typeof courseShape>[]> {
  const [depts, courses, subjects] = await Promise.all([
    h.db.select().from(h.schema.departments),
    h.db
      .select()
      .from(h.schema.courses)
      .orderBy(asc(h.schema.courses.category), asc(h.schema.courses.name)),
    h.db.select({ courseId: h.schema.subjects.courseId }).from(h.schema.subjects),
  ]);
  const deptName = new Map<number, string>(depts.map((d: { id: number; name: string }) => [d.id, d.name]));
  const counts = new Map<number, number>();
  for (const s of subjects as { courseId: number }[]) {
    counts.set(s.courseId, (counts.get(s.courseId) ?? 0) + 1);
  }
  return (courses as Array<Record<string, unknown>>).map((c) => ({
    id: c.id as number,
    name: c.name as string,
    category: c.category as "PU" | "Degree",
    departmentId: (c.departmentId as number | null) ?? null,
    departmentName:
      c.departmentId != null ? (deptName.get(c.departmentId as number) ?? null) : null,
    semesters: c.semesters as number,
    description: c.description as string,
    subjectCount: counts.get(c.id as number) ?? 0,
  }));
}

async function subjectRows(h: DbHandle): Promise<z.infer<typeof subjectShape>[]> {
  const [courses, subjects] = await Promise.all([
    h.db.select().from(h.schema.courses),
    h.db
      .select()
      .from(h.schema.subjects)
      .orderBy(asc(h.schema.subjects.semester), asc(h.schema.subjects.name)),
  ]);
  const courseName = new Map<number, string>(
    (courses as { id: number; name: string }[]).map((c) => [c.id, c.name]),
  );
  return (subjects as Array<Record<string, unknown>>).map((s) => ({
    id: s.id as number,
    courseId: s.courseId as number,
    courseName: courseName.get(s.courseId as number) ?? "",
    semester: s.semester as number,
    name: s.name as string,
    code: s.code as string,
  }));
}

async function materialRows(
  h: DbHandle,
  rows: Array<Record<string, unknown>>,
): Promise<z.infer<typeof materialShape>[]> {
  const [courses, subjects, users] = await Promise.all([
    h.db.select().from(h.schema.courses),
    h.db.select().from(h.schema.subjects),
    h.db.select({ id: h.schema.users.id, name: h.schema.users.name }).from(h.schema.users),
  ]);
  const courseName = new Map<number, string>(
    (courses as { id: number; name: string }[]).map((c) => [c.id, c.name]),
  );
  const subjectName = new Map<number, string>(
    (subjects as { id: number; name: string }[]).map((s) => [s.id, s.name]),
  );
  const userName = new Map<number, string>(
    (users as { id: number; name: string }[]).map((u) => [u.id, u.name]),
  );
  return rows.map((m) => ({
    id: m.id as number,
    title: m.title as string,
    kind: m.kind as "notes" | "question-paper" | "resource" | "lab",
    courseId: (m.courseId as number | null) ?? null,
    courseName: m.courseId != null ? (courseName.get(m.courseId as number) ?? null) : null,
    subjectId: (m.subjectId as number | null) ?? null,
    subjectName: m.subjectId != null ? (subjectName.get(m.subjectId as number) ?? null) : null,
    semester: (m.semester as number | null) ?? null,
    fileName: (m.fileName as string | null) ?? null,
    hasFile: m.blobKey != null,
    externalUrl: (m.externalUrl as string | null) ?? null,
    uploadedByName: m.uploadedBy != null ? (userName.get(m.uploadedBy as number) ?? "") : "",
    createdAt: new Date(m.createdAt as Date).toISOString(),
  }));
}

async function announcementRows(
  h: DbHandle,
  audiences: ("all" | "students" | "staff")[],
): Promise<z.infer<typeof announcementShape>[]> {
  const rows = await h.db
    .select()
    .from(h.schema.announcements)
    .where(inArray(h.schema.announcements.audience, audiences))
    .orderBy(desc(h.schema.announcements.pinned), desc(h.schema.announcements.createdAt))
    .limit(30);
  return (rows as Array<Record<string, unknown>>).map((a) => ({
    id: a.id as number,
    title: a.title as string,
    body: a.body as string,
    audience: a.audience as "all" | "students" | "staff",
    pinned: a.pinned === 1,
    createdAt: new Date(a.createdAt as Date).toISOString(),
  }));
}

async function eventRows(h: DbHandle, storage: Storage): Promise<z.infer<typeof eventShape>[]> {
  const rows = await h.db
    .select()
    .from(h.schema.events)
    .orderBy(asc(h.schema.events.eventDate));
  const out: z.infer<typeof eventShape>[] = [];
  for (const e of rows as Array<Record<string, unknown>>) {
    out.push({
      id: e.id as number,
      title: e.title as string,
      category: e.category as string,
      eventDate: e.eventDate as string,
      venue: e.venue as string,
      description: e.description as string,
      imageUrl: e.imageBlobKey ? await storage.getUrl(e.imageBlobKey as string) : null,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

export async function register(
  { h }: Ctx,
  args: ActionRequest<"register">,
): Promise<ActionResponse<"register">> {
  const email = args.email.toLowerCase();
  const existing = await h.db
    .select({ id: h.schema.users.id })
    .from(h.schema.users)
    .where(eq(h.schema.users.email, email))
    .limit(1);
  if (existing.length > 0) {
    throw new Error("An account with this email already exists. Please sign in.");
  }
  if (!args.courseId) {
    throw new Error("Please select your course.");
  }
  const inserted = await h.db
    .insert(h.schema.users)
    .values({
      role: "student",
      name: args.name,
      email,
      passwordHash: await hashPassword(args.password),
      phone: args.phone,
      courseId: args.courseId,
      semester: args.semester ?? 1,
    })
    .returning();
  const user = inserted[0] as UserRow | undefined;
  if (!user) throw new Error("Registration failed. Please try again.");
  const token = await createSession(h, user.id);
  return { token, user: toUser(user) };
}

export async function login(
  { h }: Ctx,
  args: ActionRequest<"login">,
): Promise<ActionResponse<"login">> {
  const rows = await h.db
    .select()
    .from(h.schema.users)
    .where(eq(h.schema.users.email, args.email.toLowerCase()))
    .limit(1);
  const user = rows[0] as UserRow | undefined;
  if (!user || !(await verifyPassword(args.password, user.passwordHash))) {
    throw new Error("Email or password is incorrect.");
  }
  if (user.status !== "active") {
    throw new Error("This account has been disabled. Please contact the college office.");
  }
  const token = await createSession(h, user.id);
  return { token, user: toUser(user) };
}

export async function logout(
  { h }: Ctx,
  args: ActionRequest<"logout">,
): Promise<ActionResponse<"logout">> {
  await h.db.delete(h.schema.sessions).where(eq(h.schema.sessions.token, args.token));
  return { ok: true };
}

export async function me(
  { h }: Ctx,
  args: ActionRequest<"me">,
): Promise<ActionResponse<"me">> {
  const user = await userForToken(h, args.token);
  return { user: toUser(user) };
}

export async function updateMyProfile(
  { h }: Ctx,
  args: ActionRequest<"updateMyProfile">,
): Promise<ActionResponse<"updateMyProfile">> {
  const meUser = await userForToken(h, args.token);
  const patch: Partial<UserRow> = { name: args.name, phone: args.phone };
  if (meUser.role === "staff") {
    patch.qualification = args.qualification;
    patch.expertise = args.expertise;
    patch.responsibilities = args.responsibilities;
  }
  if (meUser.role === "alumni") {
    patch.profession = args.profession;
    patch.achievement = args.achievement;
    patch.graduationYear = args.graduationYear;
  }
  if (meUser.role === "student" && args.semester != null) {
    patch.semester = args.semester;
  }
  const updated = await h.db
    .update(h.schema.users)
    .set(patch)
    .where(eq(h.schema.users.id, meUser.id))
    .returning();
  const user = updated[0] as UserRow | undefined;
  if (!user) throw new Error("Profile update failed.");
  return { user: toUser(user) };
}

export async function changePassword(
  { h }: Ctx,
  args: ActionRequest<"changePassword">,
): Promise<ActionResponse<"changePassword">> {
  const meUser = await userForToken(h, args.token);
  if (!(await verifyPassword(args.currentPassword, meUser.passwordHash))) {
    throw new Error("Current password is incorrect.");
  }
  await h.db
    .update(h.schema.users)
    .set({ passwordHash: await hashPassword(args.newPassword) })
    .where(eq(h.schema.users.id, meUser.id));
  return { ok: true };
}

export async function resetAdminCredentials(
  { h }: Ctx,
  args: ActionRequest<"resetAdminCredentials">,
): Promise<ActionResponse<"resetAdminCredentials">> {
  const rows = await h.db
    .select()
    .from(h.schema.settings)
    .where(eq(h.schema.settings.key, "admin_reset_code"))
    .limit(1);
  const armed = rows[0] as { value: string } | undefined;
  if (!armed) {
    throw new Error("This one-time reset is no longer available.");
  }
  if (!(await verifyPassword(args.resetCode, armed.value))) {
    throw new Error("The reset code is incorrect.");
  }
  const admins = await h.db
    .select()
    .from(h.schema.users)
    .where(eq(h.schema.users.role, "admin"))
    .orderBy(asc(h.schema.users.id))
    .limit(1);
  const admin = admins[0] as UserRow | undefined;
  if (!admin) {
    throw new Error("No administrator account exists to reset.");
  }
  const email = args.email.toLowerCase();
  const clash = await h.db
    .select({ id: h.schema.users.id })
    .from(h.schema.users)
    .where(eq(h.schema.users.email, email))
    .limit(1);
  if (clash[0] && (clash[0] as { id: number }).id !== admin.id) {
    throw new Error("Another account already uses this email address.");
  }
  // Consume the one-time code and record the permanent tombstone first,
  // so the reset can never be replayed even if a later step fails.
  await h.db.delete(h.schema.settings).where(eq(h.schema.settings.key, "admin_reset_code"));
  await h.db
    .insert(h.schema.settings)
    .values({ key: "admin_reset_used", value: new Date().toISOString() })
    .onConflictDoUpdate({
      target: h.schema.settings.key,
      set: { value: new Date().toISOString() },
    });
  const updated = await h.db
    .update(h.schema.users)
    .set({
      email,
      passwordHash: await hashPassword(args.newPassword),
      status: "active",
    })
    .where(eq(h.schema.users.id, admin.id))
    .returning();
  const user = updated[0] as UserRow | undefined;
  if (!user) throw new Error("Reset failed. Please try again.");
  await h.db.delete(h.schema.sessions).where(eq(h.schema.sessions.userId, admin.id));
  const token = await createSession(h, user.id);
  return { token, user: toUser(user) };
}

// ---------------------------------------------------------------------------
// Public site + dashboards
// ---------------------------------------------------------------------------

export async function getPublicSite(
  { h, storage }: Ctx,
  _args: ActionRequest<"getPublicSite">,
): Promise<ActionResponse<"getPublicSite">> {
  const settings = await readSettings(h);
  const [depts, courses, allUsers, mats] = await Promise.all([
    h.db.select().from(h.schema.departments).orderBy(asc(h.schema.departments.name)),
    courseRows(h),
    h.db.select().from(h.schema.users).where(eq(h.schema.users.status, "active")),
    h.db
      .select()
      .from(h.schema.materials)
      .orderBy(desc(h.schema.materials.createdAt))
      .limit(60),
  ]);
  const deptName = new Map<number, string>(
    (depts as { id: number; name: string }[]).map((d) => [d.id, d.name]),
  );
  const courseName = new Map<number, string>(courses.map((c) => [c.id, c.name]));
  const users = allUsers as UserRow[];
  const faculty = users
    .filter((u) => u.role === "staff")
    .map((u) => ({
      id: u.id,
      name: u.name,
      qualification: u.qualification,
      expertise: u.expertise,
      responsibilities: u.responsibilities,
      departmentName: u.departmentId != null ? (deptName.get(u.departmentId) ?? null) : null,
    }));
  const alumni = users
    .filter((u) => u.role === "alumni")
    .map((u) => ({
      id: u.id,
      name: u.name,
      graduationYear: u.graduationYear,
      profession: u.profession,
      achievement: u.achievement,
      courseName: u.courseId != null ? (courseName.get(u.courseId) ?? null) : null,
    }));
  const actRows = await h.db
    .select()
    .from(h.schema.activities)
    .orderBy(desc(h.schema.activities.createdAt));
  const resetRows = await h.db
    .select({ key: h.schema.settings.key })
    .from(h.schema.settings)
    .where(eq(h.schema.settings.key, "admin_reset_code"))
    .limit(1);
  return {
    settings,
    adminSetupRequired: !users.some((u) => u.role === "admin"),
    adminResetAvailable: resetRows.length > 0,
    departments: (depts as { id: number; name: string; description: string }[]).map((d) => ({
      id: d.id,
      name: d.name,
      description: d.description,
    })),
    courses,
    faculty,
    announcements: await announcementRows(h, ["all"]),
    events: await eventRows(h, storage),
    activities: (actRows as Array<Record<string, unknown>>).map((a) => ({
      id: a.id as number,
      kind: a.kind as "sports" | "nss",
      title: a.title as string,
      activityDate: (a.activityDate as string | null) ?? null,
      description: a.description as string,
      achievement: a.achievement as string,
    })),
    alumni,
    materials: await materialRows(h, mats as Array<Record<string, unknown>>),
    counts: {
      students: users.filter((u) => u.role === "student").length,
      staff: users.filter((u) => u.role === "staff").length,
      alumni: alumni.length,
      courses: courses.length,
      materials: (mats as unknown[]).length,
    },
  };
}

export async function submitEnquiry(
  { h }: Ctx,
  args: ActionRequest<"submitEnquiry">,
): Promise<ActionResponse<"submitEnquiry">> {
  await h.db.insert(h.schema.enquiries).values({
    name: args.name,
    phone: args.phone,
    email: args.email,
    message: args.message,
  });
  return { ok: true };
}

export async function getMaterialDownload(
  { h, storage }: Ctx,
  args: ActionRequest<"getMaterialDownload">,
): Promise<ActionResponse<"getMaterialDownload">> {
  const rows = await h.db
    .select()
    .from(h.schema.materials)
    .where(eq(h.schema.materials.id, args.id))
    .limit(1);
  const m = rows[0] as Record<string, unknown> | undefined;
  if (!m) throw new Error("Material not found.");
  return {
    url: m.blobKey ? await storage.getUrl(m.blobKey as string) : null,
    externalUrl: (m.externalUrl as string | null) ?? null,
    fileName: (m.fileName as string | null) ?? null,
  };
}

export async function getStudentDashboard(
  { h, storage }: Ctx,
  args: ActionRequest<"getStudentDashboard">,
): Promise<ActionResponse<"getStudentDashboard">> {
  const meUser = await userForToken(h, args.token);
  requireRole(meUser, ["student"]);
  const settings = await readSettings(h);
  const courses = await courseRows(h);
  const course = courses.find((c) => c.id === meUser.courseId) ?? null;
  const allSubjects = await subjectRows(h);
  const subjects = allSubjects.filter((s) => s.courseId === meUser.courseId);
  const subjectIds = new Set(subjects.map((s) => s.id));
  const matRows = await h.db
    .select()
    .from(h.schema.materials)
    .orderBy(desc(h.schema.materials.createdAt))
    .limit(100);
  const myMats = (matRows as Array<Record<string, unknown>>).filter(
    (m) =>
      m.courseId === meUser.courseId ||
      (m.subjectId != null && subjectIds.has(m.subjectId as number)) ||
      m.courseId == null,
  );
  const markRows = await h.db
    .select()
    .from(h.schema.marks)
    .where(eq(h.schema.marks.studentId, meUser.id));
  const subjectById = new Map(subjects.map((s) => [s.id, s]));
  const marks: z.infer<typeof markShape>[] = (markRows as Array<Record<string, unknown>>).map(
    (mk) => {
      const s = subjectById.get(mk.subjectId as number);
      return {
        id: mk.id as number,
        studentId: mk.studentId as number,
        subjectId: mk.subjectId as number,
        subjectName: s?.name ?? "Subject",
        subjectCode: s?.code ?? "",
        semester: s?.semester ?? 0,
        internal: (mk.internal as number | null) ?? null,
        external: (mk.external as number | null) ?? null,
      };
    },
  );
  return {
    settings,
    course,
    subjects,
    materials: await materialRows(h, myMats),
    marks,
    announcements: await announcementRows(h, ["all", "students"]),
    events: await eventRows(h, storage),
  };
}

export async function getStaffDashboard(
  { h, storage }: Ctx,
  args: ActionRequest<"getStaffDashboard">,
): Promise<ActionResponse<"getStaffDashboard">> {
  const meUser = await userForToken(h, args.token);
  requireRole(meUser, ["staff", "admin"]);
  const settings = await readSettings(h);
  const courses = await courseRows(h);
  const courseName = new Map(courses.map((c) => [c.id, c.name]));
  const subjects = await subjectRows(h);
  const studentRows = await h.db
    .select()
    .from(h.schema.users)
    .where(and(eq(h.schema.users.role, "student"), eq(h.schema.users.status, "active")))
    .orderBy(asc(h.schema.users.name));
  const myMatRows = await h.db
    .select()
    .from(h.schema.materials)
    .where(eq(h.schema.materials.uploadedBy, meUser.id))
    .orderBy(desc(h.schema.materials.createdAt));
  const markRows = await h.db.select().from(h.schema.marks);
  const subjectById = new Map(subjects.map((s) => [s.id, s]));
  return {
    settings,
    courses,
    subjects,
    students: (studentRows as Array<Record<string, unknown>>).map((s) => ({
      id: s.id as number,
      name: s.name as string,
      email: s.email as string,
      phone: s.phone as string,
      courseId: (s.courseId as number | null) ?? null,
      courseName: s.courseId != null ? (courseName.get(s.courseId as number) ?? null) : null,
      semester: (s.semester as number | null) ?? null,
    })),
    myMaterials: await materialRows(h, myMatRows as Array<Record<string, unknown>>),
    marks: (markRows as Array<Record<string, unknown>>).map((mk) => {
      const s = subjectById.get(mk.subjectId as number);
      return {
        id: mk.id as number,
        studentId: mk.studentId as number,
        subjectId: mk.subjectId as number,
        subjectName: s?.name ?? "Subject",
        subjectCode: s?.code ?? "",
        semester: s?.semester ?? 0,
        internal: (mk.internal as number | null) ?? null,
        external: (mk.external as number | null) ?? null,
      };
    }),
    announcements: await announcementRows(h, ["all", "staff"]),
  };
}

export async function uploadMaterial(
  { h, storage }: Ctx,
  args: ActionRequest<"uploadMaterial">,
): Promise<ActionResponse<"uploadMaterial">> {
  const meUser = await userForToken(h, args.token);
  requireRole(meUser, ["staff", "admin"]);
  if (!args.file && !args.externalUrl) {
    throw new Error("Attach a file or provide a link for the material.");
  }
  let blobKey: string | null = null;
  if (args.file) {
    const bytes = base64ToBytes(args.file.dataBase64);
    if (bytes.length > 10_000_000) {
      throw new Error("File is too large. Please keep uploads under 10 MB.");
    }
    blobKey = `materials/${Date.now()}-${safeFileName(args.file.fileName)}`;
    await storage.put(blobKey, bytes, args.file.mimeType);
  }
  const inserted = await h.db
    .insert(h.schema.materials)
    .values({
      title: args.title,
      kind: args.kind,
      courseId: args.courseId,
      subjectId: args.subjectId,
      semester: args.semester,
      blobKey,
      fileName: args.file?.fileName ?? null,
      externalUrl: args.externalUrl || null,
      uploadedBy: meUser.id,
    })
    .returning({ id: h.schema.materials.id });
  const row = inserted[0] as { id: number } | undefined;
  if (!row) throw new Error("Upload failed. Please try again.");
  return { id: row.id };
}

export async function deleteMaterial(
  { h, storage }: Ctx,
  args: ActionRequest<"deleteMaterial">,
): Promise<ActionResponse<"deleteMaterial">> {
  const meUser = await userForToken(h, args.token);
  requireRole(meUser, ["staff", "admin"]);
  const rows = await h.db
    .select()
    .from(h.schema.materials)
    .where(eq(h.schema.materials.id, args.id))
    .limit(1);
  const m = rows[0] as Record<string, unknown> | undefined;
  if (!m) throw new Error("Material not found.");
  if (meUser.role !== "admin" && m.uploadedBy !== meUser.id) {
    throw new Error("You can only delete materials you uploaded.");
  }
  if (m.blobKey) await storage.delete(m.blobKey as string);
  await h.db.delete(h.schema.materials).where(eq(h.schema.materials.id, args.id));
  return { ok: true };
}

export async function saveMark(
  { h }: Ctx,
  args: ActionRequest<"saveMark">,
): Promise<ActionResponse<"saveMark">> {
  const meUser = await userForToken(h, args.token);
  requireRole(meUser, ["staff", "admin"]);
  const settings = await readSettings(h);
  if (args.internal != null && args.internal > settings.internalMax) {
    throw new Error(`Internal marks cannot exceed ${settings.internalMax}.`);
  }
  if (args.external != null && args.external > settings.externalMax) {
    throw new Error(`External marks cannot exceed ${settings.externalMax}.`);
  }
  const existing = await h.db
    .select()
    .from(h.schema.marks)
    .where(
      and(
        eq(h.schema.marks.studentId, args.studentId),
        eq(h.schema.marks.subjectId, args.subjectId),
      ),
    )
    .limit(1);
  if (existing[0]) {
    await h.db
      .update(h.schema.marks)
      .set({
        internal: args.internal,
        external: args.external,
        updatedBy: meUser.id,
        updatedAt: new Date(),
      })
      .where(eq(h.schema.marks.id, (existing[0] as { id: number }).id));
  } else {
    await h.db.insert(h.schema.marks).values({
      studentId: args.studentId,
      subjectId: args.subjectId,
      internal: args.internal,
      external: args.external,
      updatedBy: meUser.id,
    });
  }
  return { ok: true };
}

export async function updateStudentRecord(
  { h }: Ctx,
  args: ActionRequest<"updateStudentRecord">,
): Promise<ActionResponse<"updateStudentRecord">> {
  const meUser = await userForToken(h, args.token);
  requireRole(meUser, ["staff", "admin"]);
  await h.db
    .update(h.schema.users)
    .set({ courseId: args.courseId, semester: args.semester })
    .where(eq(h.schema.users.id, args.studentId));
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------

export async function getAdminOverview(
  { h, storage }: Ctx,
  args: ActionRequest<"getAdminOverview">,
): Promise<ActionResponse<"getAdminOverview">> {
  const meUser = await userForToken(h, args.token);
  requireRole(meUser, ["admin"]);
  const [allUsers, depts, mats, enqs, actRows] = await Promise.all([
    h.db.select().from(h.schema.users).orderBy(asc(h.schema.users.role), asc(h.schema.users.name)),
    h.db.select().from(h.schema.departments).orderBy(asc(h.schema.departments.name)),
    h.db
      .select()
      .from(h.schema.materials)
      .orderBy(desc(h.schema.materials.createdAt))
      .limit(200),
    h.db.select().from(h.schema.enquiries).orderBy(desc(h.schema.enquiries.createdAt)),
    h.db.select().from(h.schema.activities).orderBy(desc(h.schema.activities.createdAt)),
  ]);
  const announcements = await h.db
    .select()
    .from(h.schema.announcements)
    .orderBy(desc(h.schema.announcements.createdAt));
  return {
    settings: await readSettings(h),
    users: (allUsers as UserRow[]).map(toUser),
    departments: (depts as { id: number; name: string; description: string }[]).map((d) => ({
      id: d.id,
      name: d.name,
      description: d.description,
    })),
    courses: await courseRows(h),
    subjects: await subjectRows(h),
    materials: await materialRows(h, mats as Array<Record<string, unknown>>),
    announcements: (announcements as Array<Record<string, unknown>>).map((a) => ({
      id: a.id as number,
      title: a.title as string,
      body: a.body as string,
      audience: a.audience as "all" | "students" | "staff",
      pinned: a.pinned === 1,
      createdAt: new Date(a.createdAt as Date).toISOString(),
    })),
    events: await eventRows(h, storage),
    activities: (actRows as Array<Record<string, unknown>>).map((a) => ({
      id: a.id as number,
      kind: a.kind as "sports" | "nss",
      title: a.title as string,
      activityDate: (a.activityDate as string | null) ?? null,
      description: a.description as string,
      achievement: a.achievement as string,
    })),
    enquiries: (enqs as Array<Record<string, unknown>>).map((e) => ({
      id: e.id as number,
      name: e.name as string,
      phone: e.phone as string,
      email: e.email as string,
      message: e.message as string,
      handled: e.handled === 1,
      createdAt: new Date(e.createdAt as Date).toISOString(),
    })),
  };
}

export async function saveDepartment(
  { h }: Ctx,
  args: ActionRequest<"saveDepartment">,
): Promise<ActionResponse<"saveDepartment">> {
  const meUser = await userForToken(h, args.token);
  requireRole(meUser, ["admin"]);
  if (args.id) {
    await h.db
      .update(h.schema.departments)
      .set({ name: args.name, description: args.description })
      .where(eq(h.schema.departments.id, args.id));
    return { id: args.id };
  }
  const inserted = await h.db
    .insert(h.schema.departments)
    .values({ name: args.name, description: args.description })
    .returning({ id: h.schema.departments.id });
  const row = inserted[0] as { id: number } | undefined;
  if (!row) throw new Error("Could not save the department.");
  return { id: row.id };
}

export async function deleteDepartment(
  { h }: Ctx,
  args: ActionRequest<"deleteDepartment">,
): Promise<ActionResponse<"deleteDepartment">> {
  const meUser = await userForToken(h, args.token);
  requireRole(meUser, ["admin"]);
  await h.db.delete(h.schema.departments).where(eq(h.schema.departments.id, args.id));
  return { ok: true };
}

export async function saveCourse(
  { h }: Ctx,
  args: ActionRequest<"saveCourse">,
): Promise<ActionResponse<"saveCourse">> {
  const meUser = await userForToken(h, args.token);
  requireRole(meUser, ["admin"]);
  const values = {
    name: args.name,
    category: args.category,
    departmentId: args.departmentId,
    semesters: args.semesters,
    description: args.description,
  };
  if (args.id) {
    await h.db.update(h.schema.courses).set(values).where(eq(h.schema.courses.id, args.id));
    return { id: args.id };
  }
  const inserted = await h.db
    .insert(h.schema.courses)
    .values(values)
    .returning({ id: h.schema.courses.id });
  const row = inserted[0] as { id: number } | undefined;
  if (!row) throw new Error("Could not save the course.");
  return { id: row.id };
}

export async function deleteCourse(
  { h }: Ctx,
  args: ActionRequest<"deleteCourse">,
): Promise<ActionResponse<"deleteCourse">> {
  const meUser = await userForToken(h, args.token);
  requireRole(meUser, ["admin"]);
  await h.db.delete(h.schema.courses).where(eq(h.schema.courses.id, args.id));
  return { ok: true };
}

export async function saveSubject(
  { h }: Ctx,
  args: ActionRequest<"saveSubject">,
): Promise<ActionResponse<"saveSubject">> {
  const meUser = await userForToken(h, args.token);
  requireRole(meUser, ["admin"]);
  const values = {
    courseId: args.courseId,
    semester: args.semester,
    name: args.name,
    code: args.code,
  };
  if (args.id) {
    await h.db.update(h.schema.subjects).set(values).where(eq(h.schema.subjects.id, args.id));
    return { id: args.id };
  }
  const inserted = await h.db
    .insert(h.schema.subjects)
    .values(values)
    .returning({ id: h.schema.subjects.id });
  const row = inserted[0] as { id: number } | undefined;
  if (!row) throw new Error("Could not save the subject.");
  return { id: row.id };
}

export async function deleteSubject(
  { h }: Ctx,
  args: ActionRequest<"deleteSubject">,
): Promise<ActionResponse<"deleteSubject">> {
  const meUser = await userForToken(h, args.token);
  requireRole(meUser, ["admin"]);
  await h.db.delete(h.schema.subjects).where(eq(h.schema.subjects.id, args.id));
  return { ok: true };
}

export async function saveUser(
  { h }: Ctx,
  args: ActionRequest<"saveUser">,
): Promise<ActionResponse<"saveUser">> {
  const meUser = await userForToken(h, args.token);
  requireRole(meUser, ["admin"]);
  const email = args.email.toLowerCase();
  const clash = await h.db
    .select({ id: h.schema.users.id })
    .from(h.schema.users)
    .where(eq(h.schema.users.email, email))
    .limit(1);
  if (clash[0] && (clash[0] as { id: number }).id !== args.id) {
    throw new Error("Another account already uses this email.");
  }
  const values = {
    role: args.role,
    name: args.name,
    email,
    phone: args.phone,
    status: args.status,
    courseId: args.courseId,
    semester: args.semester,
    departmentId: args.departmentId,
    qualification: args.qualification,
    expertise: args.expertise,
    responsibilities: args.responsibilities,
    graduationYear: args.graduationYear,
    profession: args.profession,
    achievement: args.achievement,
  };
  if (args.id) {
    const patch: Record<string, unknown> = { ...values };
    if (args.password) patch.passwordHash = await hashPassword(args.password);
    await h.db.update(h.schema.users).set(patch).where(eq(h.schema.users.id, args.id));
    return { id: args.id };
  }
  if (!args.password || args.password.length < 6) {
    throw new Error("Set a password of at least 6 characters for the new account.");
  }
  const inserted = await h.db
    .insert(h.schema.users)
    .values({ ...values, passwordHash: await hashPassword(args.password) })
    .returning({ id: h.schema.users.id });
  const row = inserted[0] as { id: number } | undefined;
  if (!row) throw new Error("Could not save the account.");
  return { id: row.id };
}

export async function deleteUser(
  { h }: Ctx,
  args: ActionRequest<"deleteUser">,
): Promise<ActionResponse<"deleteUser">> {
  const meUser = await userForToken(h, args.token);
  requireRole(meUser, ["admin"]);
  if (args.id === meUser.id) throw new Error("You cannot delete your own admin account.");
  await h.db.delete(h.schema.users).where(eq(h.schema.users.id, args.id));
  await h.db.delete(h.schema.sessions).where(eq(h.schema.sessions.userId, args.id));
  return { ok: true };
}

export async function saveAnnouncement(
  { h }: Ctx,
  args: ActionRequest<"saveAnnouncement">,
): Promise<ActionResponse<"saveAnnouncement">> {
  const meUser = await userForToken(h, args.token);
  requireRole(meUser, ["admin"]);
  const values = {
    title: args.title,
    body: args.body,
    audience: args.audience,
    pinned: args.pinned ? 1 : 0,
  };
  if (args.id) {
    await h.db
      .update(h.schema.announcements)
      .set(values)
      .where(eq(h.schema.announcements.id, args.id));
    return { id: args.id };
  }
  const inserted = await h.db
    .insert(h.schema.announcements)
    .values({ ...values, createdBy: meUser.id })
    .returning({ id: h.schema.announcements.id });
  const row = inserted[0] as { id: number } | undefined;
  if (!row) throw new Error("Could not publish the announcement.");
  return { id: row.id };
}

export async function deleteAnnouncement(
  { h }: Ctx,
  args: ActionRequest<"deleteAnnouncement">,
): Promise<ActionResponse<"deleteAnnouncement">> {
  const meUser = await userForToken(h, args.token);
  requireRole(meUser, ["admin"]);
  await h.db.delete(h.schema.announcements).where(eq(h.schema.announcements.id, args.id));
  return { ok: true };
}

export async function saveEvent(
  { h, storage }: Ctx,
  args: ActionRequest<"saveEvent">,
): Promise<ActionResponse<"saveEvent">> {
  const meUser = await userForToken(h, args.token);
  requireRole(meUser, ["admin"]);
  let imageBlobKey: string | null | undefined;
  if (args.image) {
    const bytes = base64ToBytes(args.image.dataBase64);
    if (bytes.length > 10_000_000) {
      throw new Error("Image is too large. Please keep it under 10 MB.");
    }
    imageBlobKey = `events/${Date.now()}-${safeFileName(args.image.fileName)}`;
    await storage.put(imageBlobKey, bytes, args.image.mimeType);
  } else if (args.removeImage) {
    imageBlobKey = null;
  }
  const values: Record<string, unknown> = {
    title: args.title,
    category: args.category,
    eventDate: args.eventDate,
    venue: args.venue,
    description: args.description,
    ...(imageBlobKey !== undefined ? { imageBlobKey } : {}),
  };
  if (args.id) {
    await h.db.update(h.schema.events).set(values).where(eq(h.schema.events.id, args.id));
    return { id: args.id };
  }
  const inserted = await h.db
    .insert(h.schema.events)
    .values({ ...values, imageBlobKey: imageBlobKey ?? null })
    .returning({ id: h.schema.events.id });
  const row = inserted[0] as { id: number } | undefined;
  if (!row) throw new Error("Could not save the event.");
  return { id: row.id };
}

export async function deleteEvent(
  { h }: Ctx,
  args: ActionRequest<"deleteEvent">,
): Promise<ActionResponse<"deleteEvent">> {
  const meUser = await userForToken(h, args.token);
  requireRole(meUser, ["admin"]);
  await h.db.delete(h.schema.events).where(eq(h.schema.events.id, args.id));
  return { ok: true };
}

export async function saveActivity(
  { h }: Ctx,
  args: ActionRequest<"saveActivity">,
): Promise<ActionResponse<"saveActivity">> {
  const meUser = await userForToken(h, args.token);
  requireRole(meUser, ["admin"]);
  const values = {
    kind: args.kind,
    title: args.title,
    activityDate: args.activityDate || null,
    description: args.description,
    achievement: args.achievement,
  };
  if (args.id) {
    await h.db
      .update(h.schema.activities)
      .set(values)
      .where(eq(h.schema.activities.id, args.id));
    return { id: args.id };
  }
  const inserted = await h.db
    .insert(h.schema.activities)
    .values(values)
    .returning({ id: h.schema.activities.id });
  const row = inserted[0] as { id: number } | undefined;
  if (!row) throw new Error("Could not save the activity.");
  return { id: row.id };
}

export async function deleteActivity(
  { h }: Ctx,
  args: ActionRequest<"deleteActivity">,
): Promise<ActionResponse<"deleteActivity">> {
  const meUser = await userForToken(h, args.token);
  requireRole(meUser, ["admin"]);
  await h.db.delete(h.schema.activities).where(eq(h.schema.activities.id, args.id));
  return { ok: true };
}

export async function setEnquiryHandled(
  { h }: Ctx,
  args: ActionRequest<"setEnquiryHandled">,
): Promise<ActionResponse<"setEnquiryHandled">> {
  const meUser = await userForToken(h, args.token);
  requireRole(meUser, ["admin"]);
  await h.db
    .update(h.schema.enquiries)
    .set({ handled: args.handled ? 1 : 0 })
    .where(eq(h.schema.enquiries.id, args.id));
  return { ok: true };
}

export async function saveSettings(
  { h }: Ctx,
  args: ActionRequest<"saveSettings">,
): Promise<ActionResponse<"saveSettings">> {
  const meUser = await userForToken(h, args.token);
  requireRole(meUser, ["admin"]);
  const entries: [string, string][] = [
    ["about", args.about],
    ["vision", args.vision],
    ["mission", args.mission],
    ["external_max", String(args.externalMax)],
    ["internal_max", String(args.internalMax)],
    ["assessment_note", args.assessmentNote],
  ];
  for (const [key, value] of entries) {
    await h.db
      .insert(h.schema.settings)
      .values({ key, value })
      .onConflictDoUpdate({ target: h.schema.settings.key, set: { value } });
  }
  return { ok: true };
}

export async function saveDriveLink(
  { h }: Ctx,
  args: ActionRequest<"saveDriveLink">,
): Promise<ActionResponse<"saveDriveLink">> {
  const meUser = await userForToken(h, args.token);
  requireRole(meUser, ["admin"]);
  if (args.driveLink && !/^https:\/\//i.test(args.driveLink)) {
    throw new Error("Please paste a full https:// Drive link, or leave it empty.");
  }
  await h.db
    .insert(h.schema.settings)
    .values({ key: "drive_link", value: args.driveLink })
    .onConflictDoUpdate({
      target: h.schema.settings.key,
      set: { value: args.driveLink },
    });
  return { ok: true };
}

export async function setupAdmin(
  { h }: Ctx,
  args: ActionRequest<"setupAdmin">,
): Promise<ActionResponse<"setupAdmin">> {
  const admins = await h.db
    .select({ id: h.schema.users.id })
    .from(h.schema.users)
    .where(eq(h.schema.users.role, "admin"))
    .limit(1);
  if (admins.length > 0) {
    throw new Error(
      "Administrator setup is already complete. Please sign in with the admin account.",
    );
  }
  const email = args.email.toLowerCase();
  const clash = await h.db
    .select({ id: h.schema.users.id })
    .from(h.schema.users)
    .where(eq(h.schema.users.email, email))
    .limit(1);
  if (clash.length > 0) {
    throw new Error("An account with this email already exists. Please sign in.");
  }
  const inserted = await h.db
    .insert(h.schema.users)
    .values({
      role: "admin",
      name: args.name,
      email,
      passwordHash: await hashPassword(args.password),
    })
    .returning();
  const user = inserted[0] as UserRow | undefined;
  if (!user) throw new Error("Setup failed. Please try again.");
  const token = await createSession(h, user.id);
  return { token, user: toUser(user) };
}

export async function seedPlatform(
  { h }: Ctx,
  _args: ActionRequest<"seedPlatform">,
): Promise<ActionResponse<"seedPlatform">> {
  const defaults: [string, string][] = [
    [
      "about",
      "Vedantha College, Raichur, offers Pre-University and undergraduate programmes across Science, Commerce, Computer Applications, Business Administration and Arts. This platform brings the college together in one place — course and department information, subject-wise study materials, internal assessment records, announcements, events, sports, NSS and alumni — for students, staff and administration.",
    ],
    [
      "vision",
      "To be a centre of learning where every student, from Pre-University to degree, grows in knowledge, character and confidence to serve society.",
    ],
    [
      "mission",
      "To provide accessible, quality higher education through structured academics and mentoring; to support learning with digital resources and well-equipped laboratories; and to nurture participation in sports, NSS and community service alongside classroom learning.",
    ],
    ["external_max", "80"],
    ["internal_max", "20"],
    [
      "assessment_note",
      "Assessment structure (80 + 20) is subject to college confirmation.",
    ],
    ["drive_link", ""],
  ];
  for (const [key, value] of defaults) {
    await h.db
      .insert(h.schema.settings)
      .values({ key, value })
      .onConflictDoNothing();
  }
  // One-time data repair: the first seed stored one department name
  // truncated ("Arts & Humanities in"). Correct that exact value so the
  // public site and the BA course show the department's full name.
  await h.db
    .update(h.schema.departments)
    .set({ name: "Arts & Humanities" })
    .where(eq(h.schema.departments.name, "Arts & Humanities in"));
  const existingCourses = await h.db
    .select({ id: h.schema.courses.id })
    .from(h.schema.courses)
    .limit(1);
  if (existingCourses.length > 0) {
    const admins = await h.db
      .select({ id: h.schema.users.id })
      .from(h.schema.users)
      .where(eq(h.schema.users.role, "admin"))
      .limit(1);
    return {
      seeded: false,
      message: "Platform already initialised.",
      adminSetupRequired: admins.length === 0,
    };
  }
  const deptSeed: [string, string][] = [
    ["Science (PU)", "Pre-University Science stream of the college."],
    ["Commerce", "Pre-University and degree Commerce programmes."],
    ["Computer Applications", "Bachelor of Computer Applications (BCA) programme."],
    ["Business Administration", "Bachelor of Business Administration (BBA) programme."],
    ["Arts & Humanities", "Bachelor of Arts (BA) programme."],
  ];
  const deptIds = new Map<string, number>();
  for (const [name, description] of deptSeed) {
    const inserted = await h.db
      .insert(h.schema.departments)
      .values({ name, description })
      .returning({ id: h.schema.departments.id });
    const row = inserted[0] as { id: number } | undefined;
    if (row) deptIds.set(name, row.id);
  }
  const courseSeed: {
    name: string;
    category: "PU" | "Degree";
    dept: string;
    semesters: number;
    description: string;
  }[] = [
    {
      name: "PU Science",
      category: "PU",
      dept: "Science (PU)",
      semesters: 4,
      description:
        "Pre-University Science stream. Subject combinations are as configured by the college.",
    },
    {
      name: "PU Commerce",
      category: "PU",
      dept: "Commerce",
      semesters: 4,
      description: "Pre-University Commerce stream.",
    },
    {
      name: "BCA",
      category: "Degree",
      dept: "Computer Applications",
      semesters: 6,
      description: "Bachelor of Computer Applications — a six-semester undergraduate degree in computing.",
    },
    {
      name: "B.Com",
      category: "Degree",
      dept: "Commerce",
      semesters: 6,
      description: "Bachelor of Commerce — a six-semester undergraduate degree in commerce.",
    },
    {
      name: "BBA",
      category: "Degree",
      dept: "Business Administration",
      semesters: 6,
      description: "Bachelor of Business Administration — a six-semester undergraduate degree in management.",
    },
    {
      name: "BA",
      category: "Degree",
      dept: "Arts & Humanities",
      semesters: 6,
      description: "Bachelor of Arts — a six-semester undergraduate degree in arts and humanities.",
    },
  ];
  for (const c of courseSeed) {
    await h.db.insert(h.schema.courses).values({
      name: c.name,
      category: c.category,
      departmentId: deptIds.get(c.dept) ?? null,
      semesters: c.semesters,
      description: c.description,
    });
  }
  return {
    seeded: true,
    message: "Platform initialised with departments, courses and site content.",
    adminSetupRequired: true,
  };
}

// ---------------------------------------------------------------------------
// Action registry: name -> handler, used by the Express routes.
// ---------------------------------------------------------------------------

export const serviceMap = {
  register,
  login,
  logout,
  me,
  updateMyProfile,
  changePassword,
  resetAdminCredentials,
  getPublicSite,
  submitEnquiry,
  getMaterialDownload,
  getStudentDashboard,
  getStaffDashboard,
  uploadMaterial,
  deleteMaterial,
  saveMark,
  updateStudentRecord,
  getAdminOverview,
  saveDepartment,
  deleteDepartment,
  saveCourse,
  deleteCourse,
  saveSubject,
  deleteSubject,
  saveUser,
  deleteUser,
  saveAnnouncement,
  deleteAnnouncement,
  saveEvent,
  deleteEvent,
  saveActivity,
  deleteActivity,
  setEnquiryHandled,
  saveSettings,
  saveDriveLink,
  setupAdmin,
  seedPlatform,
} as const;
