// File storage for study-material uploads and event photos.
//
// Two backends, chosen by environment:
//   * Supabase Storage — when SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are
//     set (plus SUPABASE_STORAGE_BUCKET, default "files"). Files go to the
//     bucket and getUrl returns a public object URL. Create the bucket as
//     PUBLIC in the Supabase dashboard (Storage → New bucket → public).
//   * Local disk — otherwise. Files live under UPLOADS_DIR (default
//     ./uploads) and getUrl returns a same-origin /api/files/<key> URL that
//     the Express app serves. Note: on Vercel the serverless filesystem is
//     ephemeral, so Supabase Storage is required there for uploads to last.
//
// Keys look like `materials/<timestamp>-<safe-name>` or
// `events/<timestamp>-<safe-name>`, exactly as the original platform named
// them, so existing blob_key values keep working after a migration.

import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export interface Storage {
  put(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  getUrl(key: string): Promise<string>;
  delete(key: string): Promise<void>;
}

export function safeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_");
}

function supabaseConfigured(): boolean {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

class LocalStorage implements Storage {
  private dir: string;

  constructor() {
    this.dir = process.env.UPLOADS_DIR ?? join(process.cwd(), "uploads");
  }

  async put(key: string, bytes: Uint8Array): Promise<void> {
    const path = join(this.dir, key);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, bytes);
  }

  async getUrl(key: string): Promise<string> {
    return `/api/files/${key}`;
  }

  async delete(key: string): Promise<void> {
    rmSync(join(this.dir, key), { force: true });
  }

  /** Absolute path of a stored key, for the /api/files route. */
  resolve(key: string): string {
    return join(this.dir, key);
  }
}

class SupabaseStorage implements Storage {
  private base: string;
  private bucket: string;
  private serviceKey: string;

  constructor() {
    this.base = (process.env.SUPABASE_URL ?? "").replace(/\/$/, "");
    this.bucket = process.env.SUPABASE_STORAGE_BUCKET ?? "files";
    this.serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  }

  async put(key: string, bytes: Uint8Array, contentType: string): Promise<void> {
    const res = await fetch(
      `${this.base}/storage/v1/object/${encodeURIComponent(this.bucket)}/${key}`,
      {
        method: "POST",
        headers: {
          apikey: this.serviceKey,
          Authorization: `Bearer ${this.serviceKey}`,
          "Content-Type": contentType,
          "x-upsert": "true",
        },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        body: bytes as any,
      },
    );
    if (!res.ok) {
      throw new Error(`Upload failed (${res.status}). Check the Storage bucket setup.`);
    }
  }

  async getUrl(key: string): Promise<string> {
    return `${this.base}/storage/v1/object/public/${encodeURIComponent(this.bucket)}/${key}`;
  }

  async delete(key: string): Promise<void> {
    await fetch(
      `${this.base}/storage/v1/object/${encodeURIComponent(this.bucket)}/${key}`,
      {
        method: "DELETE",
        headers: {
          apikey: this.serviceKey,
          Authorization: `Bearer ${this.serviceKey}`,
        },
      },
    );
  }
}

export function getStorage(): Storage {
  return supabaseConfigured() ? new SupabaseStorage() : new LocalStorage();
}

export function isLocalStorage(s: Storage): s is LocalStorage {
  return s instanceof LocalStorage;
}

export function base64ToBytes(dataBase64: string): Uint8Array {
  return new Uint8Array(Buffer.from(dataBase64, "base64"));
}
