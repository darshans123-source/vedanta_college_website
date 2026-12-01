// Express app for the Vedantha College platform backend.
//
// REST endpoints mirror every original server action (same names, same
// validation, same auth rules). JSON bodies only — file uploads travel as
// base64 inside the JSON body, exactly as the client already sends them.
//
//   Auth (token in body or `Authorization: Bearer <token>` header)
//     POST /api/auth/register          POST /api/auth/login
//     POST /api/auth/logout            GET  /api/auth/me
//     PUT  /api/auth/profile           POST /api/auth/change-password
//     POST /api/auth/reset-admin       POST /api/auth/setup-admin
//   Public site
//     GET  /api/site                   POST /api/enquiries
//     GET  /api/materials/:id/download POST /api/admin/seed
//   Portals
//     GET  /api/student/dashboard      GET  /api/staff/dashboard
//     POST /api/materials              DELETE /api/materials/:id
//     POST /api/marks                  PUT  /api/students/:id/record
//   Admin
//     GET  /api/admin/overview
//     POST /api/admin/departments      DELETE /api/admin/departments/:id
//     POST /api/admin/courses          DELETE /api/admin/courses/:id
//     POST /api/admin/subjects         DELETE /api/admin/subjects/:id
//     POST /api/admin/users            DELETE /api/admin/users/:id
//     POST /api/admin/announcements    DELETE /api/admin/announcements/:id
//     POST /api/admin/events           DELETE /api/admin/events/:id
//     POST /api/admin/activities       DELETE /api/admin/activities/:id
//     POST /api/admin/enquiries/:id/handled
//     POST /api/admin/settings         POST /api/admin/drive-link
//   Files (local-disk storage only; Supabase Storage uses public URLs)
//     GET  /api/files/*
//   Health
//     GET  /api/health
//
// Errors are always JSON: `{ "error": "<readable message>" }` with a 400
// status for validation/auth failures and 500 for unexpected failures.

import { existsSync } from "node:fs";
import { join } from "node:path";
import cors from "cors";
import express, {
  type NextFunction,
  type Request,
  type Response,
} from "express";
import { z } from "zod";
import { bearerToken } from "./auth";
import { DatabaseNotConfiguredError, dbKind, getDb } from "./db";
import { requestSchemas, responseSchemas, zodMessage, type ActionName } from "./schemas";
import * as services from "./services";
import { SheetsError } from "./sheets-client";
import { getStorage, isLocalStorage } from "./storage";

type Handler = (
  ctx: { h: Awaited<ReturnType<typeof getDb>>; storage: ReturnType<typeof getStorage> },
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  args: any,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
) => Promise<any>;

const routes: { method: "get" | "post" | "put" | "delete"; path: string; action: ActionName }[] = [
  { method: "post", path: "/api/auth/register", action: "register" },
  { method: "post", path: "/api/auth/login", action: "login" },
  { method: "post", path: "/api/auth/logout", action: "logout" },
  { method: "get", path: "/api/auth/me", action: "me" },
  { method: "put", path: "/api/auth/profile", action: "updateMyProfile" },
  { method: "post", path: "/api/auth/change-password", action: "changePassword" },
  { method: "post", path: "/api/auth/reset-admin", action: "resetAdminCredentials" },
  { method: "post", path: "/api/auth/setup-admin", action: "setupAdmin" },
  { method: "get", path: "/api/site", action: "getPublicSite" },
  { method: "post", path: "/api/enquiries", action: "submitEnquiry" },
  { method: "get", path: "/api/materials/:id/download", action: "getMaterialDownload" },
  { method: "get", path: "/api/student/dashboard", action: "getStudentDashboard" },
  { method: "get", path: "/api/staff/dashboard", action: "getStaffDashboard" },
  { method: "post", path: "/api/materials", action: "uploadMaterial" },
  { method: "delete", path: "/api/materials/:id", action: "deleteMaterial" },
  { method: "post", path: "/api/marks", action: "saveMark" },
  { method: "put", path: "/api/students/:id/record", action: "updateStudentRecord" },
  { method: "get", path: "/api/admin/overview", action: "getAdminOverview" },
  { method: "post", path: "/api/admin/departments", action: "saveDepartment" },
  { method: "delete", path: "/api/admin/departments/:id", action: "deleteDepartment" },
  { method: "post", path: "/api/admin/courses", action: "saveCourse" },
  { method: "delete", path: "/api/admin/courses/:id", action: "deleteCourse" },
  { method: "post", path: "/api/admin/subjects", action: "saveSubject" },
  { method: "delete", path: "/api/admin/subjects/:id", action: "deleteSubject" },
  { method: "post", path: "/api/admin/users", action: "saveUser" },
  { method: "delete", path: "/api/admin/users/:id", action: "deleteUser" },
  { method: "post", path: "/api/admin/announcements", action: "saveAnnouncement" },
  { method: "delete", path: "/api/admin/announcements/:id", action: "deleteAnnouncement" },
  { method: "post", path: "/api/admin/events", action: "saveEvent" },
  { method: "delete", path: "/api/admin/events/:id", action: "deleteEvent" },
  { method: "post", path: "/api/admin/activities", action: "saveActivity" },
  { method: "delete", path: "/api/admin/activities/:id", action: "deleteActivity" },
  { method: "post", path: "/api/admin/enquiries/:id/handled", action: "setEnquiryHandled" },
  { method: "post", path: "/api/admin/settings", action: "saveSettings" },
  { method: "post", path: "/api/admin/drive-link", action: "saveDriveLink" },
  { method: "post", path: "/api/admin/seed", action: "seedPlatform" },
];

export function createApp(): express.Express {
  const app = express();
  app.use(cors({ origin: true }));
  // Uploads travel as base64 JSON; keep the limit in line with the 10 MB
  // file cap plus encoding overhead.
  app.use(express.json({ limit: "16mb" }));

  // Health never touches the database: it reports which backend the
  // environment selects. "unconfigured" means Vercel with neither Google
  // Sheets nor Postgres set up (see backend/SHEETS_SETUP.md).
  app.get("/api/health", (_req, res) => {
    const kind = dbKind();
    res.json({ ok: kind !== "unconfigured", db: kind });
  });

  // Local-disk file downloads (Supabase Storage serves its own public URLs).
  app.get("/api/files/*", async (req, res, next) => {
    try {
      const storage = getStorage();
      if (!isLocalStorage(storage)) return res.status(404).json({ error: "Not found." });
      const key = (req.params as unknown as string[])[0] ?? "";
      if (!key || key.includes("..")) return res.status(400).json({ error: "Invalid file." });
      const path = storage.resolve(key);
      if (!existsSync(path)) return res.status(404).json({ error: "File not found." });
      res.sendFile(path);
    } catch (err) {
      next(err);
    }
  });

  for (const route of routes) {
    const handler: Handler = services.serviceMap[route.action] as Handler;
    const requestSchema = requestSchemas[route.action];
    const responseSchema = responseSchemas[route.action];
    app[route.method](route.path, async (req: Request, res: Response, next: NextFunction) => {
      try {
        const h = await getDb();
        // New request boundary for the Sheets read cache (Sheets handle only).
        h.beginRequest?.();
        const storage = getStorage();
        // Merge path params (ids), query/body fields and the Bearer token
        // into one argument object, exactly as the client used to pass them
        // to the server actions.
        const raw: Record<string, unknown> = {
          ...(req.body ?? {}),
          ...(req.query ?? {}),
          ...req.params,
        };
        const token = bearerToken(req);
        if (token && raw.token === undefined) raw.token = token;
        // Path ids arrive as strings; coerce the numeric ones the schemas
        // expect (id, studentId).
        for (const key of ["id", "studentId"]) {
          if (typeof raw[key] === "string" && /^\d+$/.test(raw[key] as string)) {
            raw[key] = Number(raw[key]);
          }
        }
        // PUT /api/students/:id/record addresses the student by path id,
        // but the schema names the field studentId.
        if (route.action === "updateStudentRecord" && raw.studentId === undefined) {
          raw.studentId = raw.id;
        }
        const parsed = requestSchema.safeParse(raw);
        if (!parsed.success) {
          return res.status(400).json({ error: zodMessage(parsed.error) });
        }
        const result = await handler({ h, storage }, parsed.data);
        const checked = responseSchema.safeParse(result);
        if (!checked.success) {
          console.error(`Response shape mismatch for ${route.action}:`, checked.error.issues);
          return res.status(500).json({ error: "The server returned an unexpected response." });
        }
        res.json(checked.data);
      } catch (err) {
        next(err);
      }
    });
  }

  // Serve the built client when it exists next to the backend (local
  // `bun run dev` / `bun run start`). On Vercel, static files are served
  // from the output directory instead — this branch never runs there.
  const distDir = join(process.cwd(), "client", "dist");
  if (existsSync(join(distDir, "index.html"))) {
    app.use(express.static(distDir));
    app.get("*", (_req, res) => res.sendFile(join(distDir, "index.html")));
  }

  // Error handler: readable messages for the client, no stack traces.
  // A missing database is a setup problem, not a bad request: answer 503
  // with the setup instructions instead of crashing the function (the
  // old behaviour on Vercel was a 500 FUNCTION_INVOCATION_FAILED).
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof DatabaseNotConfiguredError) {
      return res.status(503).json({ error: err.message });
    }
    if (err instanceof SheetsError) {
      return res.status(err.status).json({ error: err.message });
    }
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: zodMessage(err) });
    }
    if (err instanceof Error) {
      console.error(err);
      return res.status(400).json({ error: err.message });
    }
    console.error(err);
    return res.status(500).json({ error: "Something went wrong. Please try again." });
  });

  return app;
}

export default createApp();
