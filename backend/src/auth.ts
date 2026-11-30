// Password hashing + token sessions.
//
// Passwords use PBKDF2-SHA256 (100,000 iterations, 32-byte output) stored
// as `salt:hash` — the exact format the original platform used, so any
// accounts migrated from the preview database keep working. Sessions are
// random 64-hex-character tokens, valid for 30 days.

import { pbkdf2, randomBytes } from "node:crypto";
import { promisify } from "node:util";
import { eq } from "drizzle-orm";
import type { DbHandle } from "./db";

const pbkdf2Async = promisify(pbkdf2);

export function randomHex(byteCount: number): string {
  return randomBytes(byteCount).toString("hex");
}

async function derivePasswordBits(password: string, salt: string): Promise<string> {
  const bits = await pbkdf2Async(password, salt, 100_000, 32, "sha256");
  return bits.toString("hex");
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomHex(16);
  const hash = await derivePasswordBits(password, salt);
  return `${salt}:${hash}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const candidate = await derivePasswordBits(password, salt);
  if (candidate.length !== hash.length) return false;
  let diff = 0;
  for (let i = 0; i < candidate.length; i++) {
    diff |= candidate.charCodeAt(i) ^ hash.charCodeAt(i);
  }
  return diff === 0;
}

export type UserRow = {
  id: number;
  role: "admin" | "staff" | "student" | "alumni";
  name: string;
  email: string;
  passwordHash: string;
  phone: string;
  status: "active" | "disabled";
  courseId: number | null;
  semester: number | null;
  departmentId: number | null;
  qualification: string;
  expertise: string;
  responsibilities: string;
  graduationYear: number | null;
  profession: string;
  achievement: string;
};

export async function createSession(h: DbHandle, userId: number): Promise<string> {
  const token = randomHex(32);
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  await h.db.insert(h.schema.sessions).values({ token, userId, expiresAt });
  return token;
}

export async function userForToken(h: DbHandle, token: string): Promise<UserRow> {
  const sessions = await h.db
    .select()
    .from(h.schema.sessions)
    .where(eq(h.schema.sessions.token, token))
    .limit(1);
  const session = sessions[0] as { userId: number; expiresAt: Date } | undefined;
  if (!session || new Date(session.expiresAt).getTime() < Date.now()) {
    throw new Error("Your session has expired. Please sign in again.");
  }
  const rows = await h.db
    .select()
    .from(h.schema.users)
    .where(eq(h.schema.users.id, session.userId))
    .limit(1);
  const user = rows[0] as UserRow | undefined;
  if (!user) throw new Error("Account not found. Please sign in again.");
  if (user.status !== "active") {
    throw new Error("This account has been disabled. Please contact the college office.");
  }
  return user;
}

export function requireRole(user: UserRow, roles: UserRow["role"][]): void {
  if (!roles.includes(user.role)) {
    throw new Error("You do not have permission to do this.");
  }
}

/** Reads a `Bearer <token>` header (or a `token` query/body field). */
export function bearerToken(req: {
  headers: { authorization?: string };
  query?: Record<string, unknown>;
  body?: Record<string, unknown>;
}): string | null {
  const header = req.headers.authorization ?? "";
  if (header.toLowerCase().startsWith("bearer ")) return header.slice(7).trim() || null;
  const fromQuery = req.query?.token;
  if (typeof fromQuery === "string" && fromQuery) return fromQuery;
  const fromBody = req.body?.token;
  if (typeof fromBody === "string" && fromBody) return fromBody;
  return null;
}
