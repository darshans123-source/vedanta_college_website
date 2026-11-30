// Minimal types for Bun's built-in `bun:sqlite` driver, used only when the
// backend runs under Bun (local dev). The full driver API is much larger;
// this covers exactly what db.ts uses. drizzle-orm/bun-sqlite consumes the
// Database instance opaquely.
declare module "bun:sqlite" {
  export class Database {
    constructor(path: string);
    exec(sql: string): void;
    close(): void;
  }
}
