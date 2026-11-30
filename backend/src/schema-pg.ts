// Drizzle schema (PostgreSQL) for Supabase / Vercel.
//
// Mirrors schema-sqlite.ts exactly: same tables, same column names, same
// defaults. Differences are only the dialect ones:
//   * ids are `serial` instead of SQLite AUTOINCREMENT
//   * timestamps are `timestamp` (returned as Date) instead of integer ms
//   * marks are `double precision` instead of REAL
//   * pinned / handled stay integers (0/1) in both dialects so the service
//     layer can compare them the same way everywhere.
//   * role/category/kind columns are plain text (validation lives in Zod,
//     not in the database), matching the SQLite behaviour.
//
// NOTE: this is the schema the backend itself uses. It is intentionally
// different from `supabase/schema.sql` at the repo root, which models the
// platform on Supabase Auth (auth.users + profiles with uuid ids). This
// backend keeps its own token-based auth (users + sessions tables), so it
// needs its own tables — created by `backend/migrations/0001_pg.sql`.

import {
  doublePrecision,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  role: text("role").notNull(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  phone: text("phone").notNull().default(""),
  status: text("status").notNull().default("active"),
  courseId: integer("course_id"),
  semester: integer("semester"),
  departmentId: integer("department_id"),
  qualification: text("qualification").notNull().default(""),
  expertise: text("expertise").notNull().default(""),
  responsibilities: text("responsibilities").notNull().default(""),
  graduationYear: integer("graduation_year"),
  profession: text("profession").notNull().default(""),
  achievement: text("achievement").notNull().default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const sessions = pgTable("sessions", {
  token: text("token").primaryKey(),
  userId: integer("user_id").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  expiresAt: timestamp("expires_at").notNull(),
});

export const departments = pgTable("departments", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
});

export const courses = pgTable("courses", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  category: text("category").notNull(),
  departmentId: integer("department_id"),
  semesters: integer("semesters").notNull().default(6),
  description: text("description").notNull().default(""),
});

export const subjects = pgTable("subjects", {
  id: serial("id").primaryKey(),
  courseId: integer("course_id").notNull(),
  semester: integer("semester").notNull(),
  name: text("name").notNull(),
  code: text("code").notNull().default(""),
});

export const materials = pgTable("materials", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  kind: text("kind").notNull(),
  courseId: integer("course_id"),
  subjectId: integer("subject_id"),
  semester: integer("semester"),
  blobKey: text("blob_key"),
  fileName: text("file_name"),
  externalUrl: text("external_url"),
  uploadedBy: integer("uploaded_by"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const marks = pgTable("marks", {
  id: serial("id").primaryKey(),
  studentId: integer("student_id").notNull(),
  subjectId: integer("subject_id").notNull(),
  internal: doublePrecision("internal"),
  external: doublePrecision("external"),
  updatedBy: integer("updated_by"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const announcements = pgTable("announcements", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  audience: text("audience").notNull().default("all"),
  pinned: integer("pinned").notNull().default(0),
  createdBy: integer("created_by"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const events = pgTable("events", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  category: text("category").notNull().default("General"),
  eventDate: text("event_date").notNull(),
  venue: text("venue").notNull().default(""),
  description: text("description").notNull().default(""),
  imageBlobKey: text("image_blob_key"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const activities = pgTable("activities", {
  id: serial("id").primaryKey(),
  kind: text("kind").notNull(),
  title: text("title").notNull(),
  activityDate: text("activity_date"),
  description: text("description").notNull().default(""),
  achievement: text("achievement").notNull().default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const enquiries = pgTable("enquiries", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  phone: text("phone").notNull().default(""),
  email: text("email").notNull().default(""),
  message: text("message").notNull(),
  handled: integer("handled").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});
