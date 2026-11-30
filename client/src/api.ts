// Typed REST client for the standalone Express backend.
//
// The method names and signatures are exactly the ones the pages used with
// the old space-sdk action client, so no call site changes: `api.login({...})`
// still returns `{ token, user }` and throws an Error carrying the server's
// readable message on failure (the pages read `e.message`).
//
// Base URL: same origin `/api` by default (the backend serves the client in
// local dev, and Vercel rewrites /api/* to the serverless function). Set
// VITE_API_URL at build time to point the client at a separately hosted
// backend instead.

import type { ActionName, ActionRequest, ActionResponse } from "../../backend/src/schemas";

const env = (
  import.meta as unknown as { env?: Record<string, string | undefined> }
).env;

export const API_BASE: string = (env?.VITE_API_URL ?? "").replace(/\/$/, "") || "/api";

/** Error thrown when the backend answers with a non-OK status. */
export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

type Endpoint = { method: "GET" | "POST" | "PUT" | "DELETE"; path: string };

const endpoints: Record<ActionName, Endpoint> = {
  register: { method: "POST", path: "/auth/register" },
  login: { method: "POST", path: "/auth/login" },
  logout: { method: "POST", path: "/auth/logout" },
  me: { method: "GET", path: "/auth/me" },
  updateMyProfile: { method: "PUT", path: "/auth/profile" },
  changePassword: { method: "POST", path: "/auth/change-password" },
  resetAdminCredentials: { method: "POST", path: "/auth/reset-admin" },
  getPublicSite: { method: "GET", path: "/site" },
  submitEnquiry: { method: "POST", path: "/enquiries" },
  getMaterialDownload: { method: "GET", path: "/materials/:id/download" },
  getStudentDashboard: { method: "GET", path: "/student/dashboard" },
  getStaffDashboard: { method: "GET", path: "/staff/dashboard" },
  uploadMaterial: { method: "POST", path: "/materials" },
  deleteMaterial: { method: "DELETE", path: "/materials/:id" },
  saveMark: { method: "POST", path: "/marks" },
  updateStudentRecord: { method: "PUT", path: "/students/:id/record" },
  getAdminOverview: { method: "GET", path: "/admin/overview" },
  saveDepartment: { method: "POST", path: "/admin/departments" },
  deleteDepartment: { method: "DELETE", path: "/admin/departments/:id" },
  saveCourse: { method: "POST", path: "/admin/courses" },
  deleteCourse: { method: "DELETE", path: "/admin/courses/:id" },
  saveSubject: { method: "POST", path: "/admin/subjects" },
  deleteSubject: { method: "DELETE", path: "/admin/subjects/:id" },
  saveUser: { method: "POST", path: "/admin/users" },
  deleteUser: { method: "DELETE", path: "/admin/users/:id" },
  saveAnnouncement: { method: "POST", path: "/admin/announcements" },
  deleteAnnouncement: { method: "DELETE", path: "/admin/announcements/:id" },
  saveEvent: { method: "POST", path: "/admin/events" },
  deleteEvent: { method: "DELETE", path: "/admin/events/:id" },
  saveActivity: { method: "POST", path: "/admin/activities" },
  deleteActivity: { method: "DELETE", path: "/admin/activities/:id" },
  setEnquiryHandled: { method: "POST", path: "/admin/enquiries/:id/handled" },
  saveSettings: { method: "POST", path: "/admin/settings" },
  saveDriveLink: { method: "POST", path: "/admin/drive-link" },
  setupAdmin: { method: "POST", path: "/auth/setup-admin" },
  seedPlatform: { method: "POST", path: "/admin/seed" },
};

async function call<N extends ActionName>(
  name: N,
  args: ActionRequest<N>,
): Promise<ActionResponse<N>> {
  const { method, path } = endpoints[name];
  let url = `${API_BASE}${path}`;
  const init: RequestInit = {
    method,
    headers: { "Content-Type": "application/json" },
  };
  const body: Record<string, unknown> = { ...(args as Record<string, unknown>) };
  // Path params (ids) go in the URL; the token goes in the header.
  url = url.replace(/:([a-zA-Z]+)/g, (_m, key) => {
    const value = body[key];
    delete body[key];
    return encodeURIComponent(String(value));
  });
  const token = body.token;
  delete body.token;
  if (typeof token === "string" && token) {
    (init.headers as Record<string, string>).Authorization = `Bearer ${token}`;
  }
  if (method === "GET") {
    // GETs carry no body; any remaining args (none in practice) are dropped.
  } else {
    init.body = JSON.stringify(body);
  }
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    throw new ApiError("Could not reach the server. Please check your connection and try again.", 0);
  }
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const message =
      data && typeof data === "object" && "error" in data && typeof data.error === "string"
        ? data.error
        : `Request failed (${res.status}). Please try again.`;
    throw new ApiError(message, res.status);
  }
  return data as ActionResponse<N>;
}

function method<N extends ActionName>(
  name: N,
): (args: ActionRequest<N>) => Promise<ActionResponse<N>> {
  return (args) => call(name, args);
}

/** Same call surface the pages used before — now backed by REST. */
export const api = {
  register: method("register"),
  login: method("login"),
  logout: method("logout"),
  me: method("me"),
  updateMyProfile: method("updateMyProfile"),
  changePassword: method("changePassword"),
  resetAdminCredentials: method("resetAdminCredentials"),
  getPublicSite: method("getPublicSite"),
  submitEnquiry: method("submitEnquiry"),
  getMaterialDownload: method("getMaterialDownload"),
  getStudentDashboard: method("getStudentDashboard"),
  getStaffDashboard: method("getStaffDashboard"),
  uploadMaterial: method("uploadMaterial"),
  deleteMaterial: method("deleteMaterial"),
  saveMark: method("saveMark"),
  updateStudentRecord: method("updateStudentRecord"),
  getAdminOverview: method("getAdminOverview"),
  saveDepartment: method("saveDepartment"),
  deleteDepartment: method("deleteDepartment"),
  saveCourse: method("saveCourse"),
  deleteCourse: method("deleteCourse"),
  saveSubject: method("saveSubject"),
  deleteSubject: method("deleteSubject"),
  saveUser: method("saveUser"),
  deleteUser: method("deleteUser"),
  saveAnnouncement: method("saveAnnouncement"),
  deleteAnnouncement: method("deleteAnnouncement"),
  saveEvent: method("saveEvent"),
  deleteEvent: method("deleteEvent"),
  saveActivity: method("saveActivity"),
  deleteActivity: method("deleteActivity"),
  setEnquiryHandled: method("setEnquiryHandled"),
  saveSettings: method("saveSettings"),
  saveDriveLink: method("saveDriveLink"),
  setupAdmin: method("setupAdmin"),
  seedPlatform: method("seedPlatform"),
} as const;

// Response / request types for a method, as the pages used them before:
//   type AdminData = ApiResponse<typeof api, "getAdminOverview">;
export type ApiResponse<T, K extends keyof T> = T[K] extends (
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  args: any,
) => Promise<infer R>
  ? R
  : never;
export type ApiRequest<T, K extends keyof T> = T[K] extends (
  args: infer A,
) => Promise<unknown>
  ? A
  : never;
