// Local entry point: `bun run dev` / `bun run start`.
import { dbKind, getDb } from "./db";
import app from "./server";

const port = Number(process.env.PORT ?? 3001);

try {
  await getDb(); // create tables / tabs on first start if they do not exist yet
} catch (err) {
  console.error(`Cannot start: ${err instanceof Error ? err.message : err}`);
  process.exit(1);
}
app.listen(port, () => {
  console.log(`Vedantha College backend listening on http://localhost:${port} (db: ${dbKind()})`);
});
