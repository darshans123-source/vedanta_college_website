// One-time owner admin-reset arming (run locally, never on Vercel):
//
//   bun backend/src/arm-reset.ts <reset-code>
//
// Stores a PBKDF2 hash of <reset-code> in settings under `admin_reset_code`.
// The college owner then uses that code once on the sign-in screen
// ("Reset admin access") to set a new admin email + password; the code is
// consumed on use and can never be reused. Refuses to arm if a reset was
// already used (the `admin_reset_used` tombstone exists).
//
// The code itself is never stored — only its hash — and it must be at
// least 8 characters. Keep it private: anyone with the code can take over
// the admin account while it is armed.

import { eq } from "drizzle-orm";
import { hashPassword } from "./auth";
import { getDb } from "./db";

const code = process.argv[2];
if (!code || code.length < 8) {
  console.error("Usage: bun backend/src/arm-reset.ts <reset-code>  (at least 8 characters)");
  process.exit(1);
}

const h = await getDb();
const used = await h.db
  .select()
  .from(h.schema.settings)
  .where(eq(h.schema.settings.key, "admin_reset_used"))
  .limit(1);
if (used.length > 0) {
  console.error("A one-time admin reset was already used. It can never be armed again.");
  process.exit(1);
}

await h.db
  .insert(h.schema.settings)
  .values({ key: "admin_reset_code", value: await hashPassword(code) })
  .onConflictDoUpdate({
    target: h.schema.settings.key,
    set: { value: await hashPassword(code) },
  });

console.log(
  "One-time admin reset armed. Use the code once on the sign-in screen; it is consumed on use.",
);
process.exit(0);
