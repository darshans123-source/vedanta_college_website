// Local entry point: `bun run dev` / `bun run start`.
import { dbKind, getDb } from "./db";
import app from "./server";

const port = Number(process.env.PORT ?? 3001);

await getDb(); // create tables on first start if they do not exist yet
app.listen(port, () => {
  console.log(`Vedantha College backend listening on http://localhost:${port} (db: ${dbKind()})`);
});
