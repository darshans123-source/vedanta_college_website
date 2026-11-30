// Shared Zod schemas for the Vedantha College platform.
//
// These are the exact request/response contracts the original server actions
// enforced (ported from the space-sdk `server/src/actions.ts`). The Express
// routes validate incoming bodies against the request schemas and the
// client imports the response shapes as types only. `requestSchemas` is also
// what `client/src/fields.ts` reads to generate form-input attributes, so the
// page and the server can never disagree about a field's limits.
//
// No server-only imports here — this file is safe to import from the client
// bundle as `import type`.

import { z } from "zod";

export const roleEnum = z.enum(["admin", "staff", "student", "alumni"]);
export const audienceEnum = z.enum(["all", "students", "staff"]);
export const materialKindEnum = z.enum(["notes", "question-paper", "resource", "lab"]);
export const activityKindEnum = z.enum(["sports", "nss"]);
export const categoryEnum = z.enum(["PU", "Degree"]);

export const userShape = z.object({
  id: z.number(),
  role: roleEnum,
  name: z.string(),
  email: z.string(),
  phone: z.string(),
  status: z.enum(["active", "disabled"]),
  courseId: z.number().nullable(),
  semester: z.number().nullable(),
  departmentId: z.number().nullable(),
  qualification: z.string(),
  expertise: z.string(),
  responsibilities: z.string(),
  graduationYear: z.number().nullable(),
  profession: z.string(),
  achievement: z.string(),
});

export const settingsShape = z.object({
  about: z.string(),
  vision: z.string(),
  mission: z.string(),
  externalMax: z.number(),
  internalMax: z.number(),
  assessmentNote: z.string(),
  driveLink: z.string(),
});

export const courseShape = z.object({
  id: z.number(),
  name: z.string(),
  category: categoryEnum,
  departmentId: z.number().nullable(),
  departmentName: z.string().nullable(),
  semesters: z.number(),
  description: z.string(),
  subjectCount: z.number(),
});

export const subjectShape = z.object({
  id: z.number(),
  courseId: z.number(),
  courseName: z.string(),
  semester: z.number(),
  name: z.string(),
  code: z.string(),
});

export const materialShape = z.object({
  id: z.number(),
  title: z.string(),
  kind: materialKindEnum,
  courseId: z.number().nullable(),
  courseName: z.string().nullable(),
  subjectId: z.number().nullable(),
  subjectName: z.string().nullable(),
  semester: z.number().nullable(),
  fileName: z.string().nullable(),
  hasFile: z.boolean(),
  externalUrl: z.string().nullable(),
  uploadedByName: z.string(),
  createdAt: z.string(),
});

export const announcementShape = z.object({
  id: z.number(),
  title: z.string(),
  body: z.string(),
  audience: audienceEnum,
  pinned: z.boolean(),
  createdAt: z.string(),
});

export const eventShape = z.object({
  id: z.number(),
  title: z.string(),
  category: z.string(),
  eventDate: z.string(),
  venue: z.string(),
  description: z.string(),
  imageUrl: z.string().nullable(),
});

export const activityShape = z.object({
  id: z.number(),
  kind: activityKindEnum,
  title: z.string(),
  activityDate: z.string().nullable(),
  description: z.string(),
  achievement: z.string(),
});

export const markShape = z.object({
  id: z.number(),
  studentId: z.number(),
  subjectId: z.number(),
  subjectName: z.string(),
  subjectCode: z.string(),
  semester: z.number(),
  internal: z.number().nullable(),
  external: z.number().nullable(),
});

export const filePayloadShape = z.object({
  dataBase64: z.string().min(1).max(14_000_000),
  fileName: z.string().min(1).max(200),
  mimeType: z.string().max(120).default("application/octet-stream"),
});

const tokenField = z.string().min(1);

// ---------------------------------------------------------------------------
// Request schemas, keyed by action name (same names the client used before).
// ---------------------------------------------------------------------------

export const requestSchemas = {
  register: z.object({
    role: z.enum(["student"]),
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(160),
    password: z.string().min(6).max(100),
    phone: z.string().trim().max(30).default(""),
    courseId: z.number().int().positive().nullable().default(null),
    semester: z.number().int().min(1).max(12).nullable().default(null),
  }),
  login: z.object({
    email: z.string().trim().email().max(160),
    password: z.string().min(1).max(100),
  }),
  logout: z.object({ token: tokenField }),
  me: z.object({ token: tokenField }),
  updateMyProfile: z.object({
    token: tokenField,
    name: z.string().trim().min(2).max(120),
    phone: z.string().trim().max(30).default(""),
    qualification: z.string().trim().max(200).default(""),
    expertise: z.string().trim().max(300).default(""),
    responsibilities: z.string().trim().max(500).default(""),
    profession: z.string().trim().max(160).default(""),
    achievement: z.string().trim().max(500).default(""),
    graduationYear: z.number().int().min(1950).max(2100).nullable().default(null),
    semester: z.number().int().min(1).max(12).nullable().default(null),
  }),
  changePassword: z.object({
    token: tokenField,
    currentPassword: z.string().min(1).max(100),
    newPassword: z.string().min(6).max(100),
  }),
  resetAdminCredentials: z.object({
    resetCode: z.string().trim().min(1).max(200),
    email: z.string().trim().email().max(160),
    newPassword: z.string().min(6).max(100),
  }),
  getPublicSite: z.object({}),
  submitEnquiry: z.object({
    name: z.string().trim().min(2).max(120),
    phone: z.string().trim().max(30).default(""),
    email: z.string().trim().max(160).default(""),
    message: z.string().trim().min(5).max(2000),
  }),
  getMaterialDownload: z.object({ id: z.number().int().positive() }),
  getStudentDashboard: z.object({ token: tokenField }),
  getStaffDashboard: z.object({ token: tokenField }),
  uploadMaterial: z.object({
    token: tokenField,
    title: z.string().trim().min(2).max(200),
    kind: materialKindEnum,
    courseId: z.number().int().positive().nullable().default(null),
    subjectId: z.number().int().positive().nullable().default(null),
    semester: z.number().int().min(1).max(12).nullable().default(null),
    externalUrl: z.string().trim().max(1000).default(""),
    file: filePayloadShape.nullable().default(null),
  }),
  deleteMaterial: z.object({ token: tokenField, id: z.number().int().positive() }),
  saveMark: z.object({
    token: tokenField,
    studentId: z.number().int().positive(),
    subjectId: z.number().int().positive(),
    internal: z.number().min(0).max(100).nullable(),
    external: z.number().min(0).max(100).nullable(),
  }),
  updateStudentRecord: z.object({
    token: tokenField,
    studentId: z.number().int().positive(),
    courseId: z.number().int().positive().nullable(),
    semester: z.number().int().min(1).max(12).nullable(),
  }),
  getAdminOverview: z.object({ token: tokenField }),
  saveDepartment: z.object({
    token: tokenField,
    id: z.number().int().positive().nullable().default(null),
    name: z.string().trim().min(2).max(120),
    description: z.string().trim().max(600).default(""),
  }),
  deleteDepartment: z.object({ token: tokenField, id: z.number().int().positive() }),
  saveCourse: z.object({
    token: tokenField,
    id: z.number().int().positive().nullable().default(null),
    name: z.string().trim().min(2).max(120),
    category: categoryEnum,
    departmentId: z.number().int().positive().nullable().default(null),
    semesters: z.number().int().min(1).max(12).default(6),
    description: z.string().trim().max(800).default(""),
  }),
  deleteCourse: z.object({ token: tokenField, id: z.number().int().positive() }),
  saveSubject: z.object({
    token: tokenField,
    id: z.number().int().positive().nullable().default(null),
    courseId: z.number().int().positive(),
    semester: z.number().int().min(1).max(12),
    name: z.string().trim().min(2).max(160),
    code: z.string().trim().max(30).default(""),
  }),
  deleteSubject: z.object({ token: tokenField, id: z.number().int().positive() }),
  saveUser: z.object({
    token: tokenField,
    id: z.number().int().positive().nullable().default(null),
    role: roleEnum,
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(160),
    password: z.string().max(100).default(""),
    phone: z.string().trim().max(30).default(""),
    status: z.enum(["active", "disabled"]).default("active"),
    courseId: z.number().int().positive().nullable().default(null),
    semester: z.number().int().min(1).max(12).nullable().default(null),
    departmentId: z.number().int().positive().nullable().default(null),
    qualification: z.string().trim().max(200).default(""),
    expertise: z.string().trim().max(300).default(""),
    responsibilities: z.string().trim().max(500).default(""),
    graduationYear: z.number().int().min(1950).max(2100).nullable().default(null),
    profession: z.string().trim().max(160).default(""),
    achievement: z.string().trim().max(500).default(""),
  }),
  deleteUser: z.object({ token: tokenField, id: z.number().int().positive() }),
  saveAnnouncement: z.object({
    token: tokenField,
    id: z.number().int().positive().nullable().default(null),
    title: z.string().trim().min(2).max(200),
    body: z.string().trim().min(2).max(3000),
    audience: audienceEnum.default("all"),
    pinned: z.boolean().default(false),
  }),
  deleteAnnouncement: z.object({ token: tokenField, id: z.number().int().positive() }),
  saveEvent: z.object({
    token: tokenField,
    id: z.number().int().positive().nullable().default(null),
    title: z.string().trim().min(2).max(200),
    category: z.string().trim().min(2).max(60),
    eventDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date"),
    venue: z.string().trim().max(160).default(""),
    description: z.string().trim().max(2000).default(""),
    removeImage: z.boolean().default(false),
    image: z
      .object({
        dataBase64: z.string().min(1).max(14_000_000),
        fileName: z.string().min(1).max(200),
        mimeType: z.string().max(120).default("image/jpeg"),
      })
      .nullable()
      .default(null),
  }),
  deleteEvent: z.object({ token: tokenField, id: z.number().int().positive() }),
  saveActivity: z.object({
    token: tokenField,
    id: z.number().int().positive().nullable().default(null),
    kind: activityKindEnum,
    title: z.string().trim().min(2).max(200),
    activityDate: z.string().max(10).nullable().default(null),
    description: z.string().trim().max(2000).default(""),
    achievement: z.string().trim().max(500).default(""),
  }),
  deleteActivity: z.object({ token: tokenField, id: z.number().int().positive() }),
  setEnquiryHandled: z.object({
    token: tokenField,
    id: z.number().int().positive(),
    handled: z.boolean(),
  }),
  saveSettings: z.object({
    token: tokenField,
    about: z.string().trim().max(4000),
    vision: z.string().trim().max(2000),
    mission: z.string().trim().max(2000),
    externalMax: z.number().int().min(1).max(500),
    internalMax: z.number().int().min(0).max(500),
    assessmentNote: z.string().trim().max(500),
  }),
  saveDriveLink: z.object({
    token: tokenField,
    driveLink: z.string().trim().max(1000),
  }),
  setupAdmin: z.object({
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(160),
    password: z.string().min(8).max(100),
  }),
  seedPlatform: z.object({}),
} as const;

export type ActionName = keyof typeof requestSchemas;
export type ActionRequest<N extends ActionName> = z.infer<(typeof requestSchemas)[N]>;

// ---------------------------------------------------------------------------
// Response schemas (mirror the original action responses exactly).
// ---------------------------------------------------------------------------

const authResponse = z.object({ token: z.string(), user: userShape });
const okResponse = z.object({ ok: z.boolean() });
const idResponse = z.object({ id: z.number() });

export const responseSchemas = {
  register: authResponse,
  login: authResponse,
  logout: okResponse,
  me: z.object({ user: userShape }),
  updateMyProfile: z.object({ user: userShape }),
  changePassword: okResponse,
  resetAdminCredentials: authResponse,
  getPublicSite: z.object({
    settings: settingsShape,
    adminSetupRequired: z.boolean(),
    adminResetAvailable: z.boolean(),
    departments: z.array(z.object({ id: z.number(), name: z.string(), description: z.string() })),
    courses: z.array(courseShape),
    faculty: z.array(
      z.object({
        id: z.number(),
        name: z.string(),
        qualification: z.string(),
        expertise: z.string(),
        responsibilities: z.string(),
        departmentName: z.string().nullable(),
      }),
    ),
    announcements: z.array(announcementShape),
    events: z.array(eventShape),
    activities: z.array(activityShape),
    alumni: z.array(
      z.object({
        id: z.number(),
        name: z.string(),
        graduationYear: z.number().nullable(),
        profession: z.string(),
        achievement: z.string(),
        courseName: z.string().nullable(),
      }),
    ),
    materials: z.array(materialShape),
    counts: z.object({
      students: z.number(),
      staff: z.number(),
      alumni: z.number(),
      courses: z.number(),
      materials: z.number(),
    }),
  }),
  submitEnquiry: okResponse,
  getMaterialDownload: z.object({
    url: z.string().nullable(),
    externalUrl: z.string().nullable(),
    fileName: z.string().nullable(),
  }),
  getStudentDashboard: z.object({
    settings: settingsShape,
    course: courseShape.nullable(),
    subjects: z.array(subjectShape),
    materials: z.array(materialShape),
    marks: z.array(markShape),
    announcements: z.array(announcementShape),
    events: z.array(eventShape),
  }),
  getStaffDashboard: z.object({
    settings: settingsShape,
    courses: z.array(courseShape),
    subjects: z.array(subjectShape),
    students: z.array(
      z.object({
        id: z.number(),
        name: z.string(),
        email: z.string(),
        phone: z.string(),
        courseId: z.number().nullable(),
        courseName: z.string().nullable(),
        semester: z.number().nullable(),
      }),
    ),
    myMaterials: z.array(materialShape),
    marks: z.array(markShape),
    announcements: z.array(announcementShape),
  }),
  uploadMaterial: idResponse,
  deleteMaterial: okResponse,
  saveMark: okResponse,
  updateStudentRecord: okResponse,
  getAdminOverview: z.object({
    settings: settingsShape,
    users: z.array(userShape),
    departments: z.array(z.object({ id: z.number(), name: z.string(), description: z.string() })),
    courses: z.array(courseShape),
    subjects: z.array(subjectShape),
    materials: z.array(materialShape),
    announcements: z.array(announcementShape),
    events: z.array(eventShape),
    activities: z.array(activityShape),
    enquiries: z.array(
      z.object({
        id: z.number(),
        name: z.string(),
        phone: z.string(),
        email: z.string(),
        message: z.string(),
        handled: z.boolean(),
        createdAt: z.string(),
      }),
    ),
  }),
  saveDepartment: idResponse,
  deleteDepartment: okResponse,
  saveCourse: idResponse,
  deleteCourse: okResponse,
  saveSubject: idResponse,
  deleteSubject: okResponse,
  saveUser: idResponse,
  deleteUser: okResponse,
  saveAnnouncement: idResponse,
  deleteAnnouncement: okResponse,
  saveEvent: idResponse,
  deleteEvent: okResponse,
  saveActivity: idResponse,
  deleteActivity: okResponse,
  setEnquiryHandled: okResponse,
  saveSettings: okResponse,
  saveDriveLink: okResponse,
  setupAdmin: authResponse,
  seedPlatform: z.object({
    seeded: z.boolean(),
    message: z.string(),
    adminSetupRequired: z.boolean(),
  }),
} as const;

export type ActionResponse<N extends ActionName> = z.infer<(typeof responseSchemas)[N]>;

/** First readable message from a Zod validation failure. */
export function zodMessage(error: z.ZodError): string {
  const issue = error.issues[0];
  return issue?.message ?? "Please check the details and try again.";
}
