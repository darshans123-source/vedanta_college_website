// Drizzle schema (SQLite) for local development.
//
// Mirrors schema-pg.ts exactly: same tables, same column names, same
// defaults. The service layer only relies on column names and on created_at
// / updated_at / expires_at coming back as Date objects, which both
// dialects provide (integer ms here, timestamp in Postgres).

import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";
export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  role: text("role", { enum: ["admin", "staff", "student", "alumni"] }).notNull(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  phone: text("phone").notNull().default(""),
  status: text("status", { enum: ["active", "disabled"] }).notNull().default("active"),
  // Student fields
  courseId: integer("course_id"),
  semester: integer("semester"),
  // Staff fields
  departmentId: integer("department_id"),
  qualification: text("qualification").notNull().default(""),
  expertise: text("expertise").notNull().default(""),
  responsibilities: text("responsibilities").notNull().default(""),
  // Alumni fields
  graduationYear: integer("graduation_year"),
  profession: text("profession").notNull().default(""),
  achievement: text("achievement").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const sessions = sqliteTable("sessions", {
  token: text("token").primaryKey(),
  userId: integer("user_id").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
});

export const departments = sqliteTable("departments", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
});

export const courses = sqliteTable("courses", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  category: text("category", { enum: ["PU", "Degree"] }).notNull(),
  departmentId: integer("department_id"),
  semesters: integer("semesters").notNull().default(6),
  description: text("description").notNull().default(""),
});

export const subjects = sqliteTable("subjects", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  courseId: integer("course_id").notNull(),
  semester: integer("semester").notNull(),
  name: text("name").notNull(),
  code: text("code").notNull().default(""),
});

export const materials = sqliteTable("materials", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  kind: text("kind", {
    enum: ["notes", "question-paper", "resource", "lab"],
  }).notNull(),
  courseId: integer("course_id"),
  subjectId: integer("subject_id"),
  semester: integer("semester"),
  blobKey: text("blob_key"),
  fileName: text("file_name"),
  externalUrl: text("external_url"),
  uploadedBy: integer("uploaded_by"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const marks = sqliteTable("marks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  studentId: integer("student_id").notNull(),
  subjectId: integer("subject_id").notNull(),
  internal: real("internal"),
  external: real("external"),
  updatedBy: integer("updated_by"),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const announcements = sqliteTable("announcements", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  body: text("body").notNull(),
  audience: text("audience", { enum: ["all", "students", "staff"] })
    .notNull()
    .default("all"),
  pinned: integer("pinned").notNull().default(0),
  createdBy: integer("created_by"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const events = sqliteTable("events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  category: text("category").notNull().default("General"),
  eventDate: text("event_date").notNull(),
  venue: text("venue").notNull().default(""),
  description: text("description").notNull().default(""),
  imageBlobKey: text("image_blob_key"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const activities = sqliteTable("activities", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  kind: text("kind", { enum: ["sports", "nss"] }).notNull(),
  title: text("title").notNull(),
  activityDate: text("activity_date"),
  description: text("description").notNull().default(""),
  achievement: text("achievement").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const enquiries = sqliteTable("enquiries", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  phone: text("phone").notNull().default(""),
  email: text("email").notNull().default(""),
  message: text("message").notNull(),
  handled: integer("handled").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});
