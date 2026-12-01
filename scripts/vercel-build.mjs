// Vercel build: produces the Build Output API layout in .vercel/output.
// This is the fix for the live 500: Vercel's own bundling of api/*.ts as
// ESM crashes Express's CJS dep `depd` at import time
// ("Dynamic require of 'path' is not supported"), so the API ships as a
// Bun-built bundle instead, and Vercel serves it from .vercel/output.
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { join } from "node:path";

const root = process.cwd();
const out = join(root, ".vercel", "output");
rmSync(out, { recursive: true, force: true });

// 1. Client -> .vercel/output/static
execSync("bun ./client/build.mjs", { stdio: "inherit", cwd: root });
mkdirSync(join(out, "static"), { recursive: true });
cpSync(join(root, "client", "dist"), join(out, "static"), { recursive: true });

// 2. API bundle -> .vercel/output/functions/api/index.func
const funcDir = join(out, "functions", "api", "index.func");
mkdirSync(funcDir, { recursive: true });
execSync(
  `bun build ./backend/src/api-entry.ts --target=node --outfile=${join(funcDir, "index.mjs")}`,
  { stdio: "inherit", cwd: root },
);
writeFileSync(
  join(funcDir, ".vc-config.json"),
  JSON.stringify({ runtime: "nodejs22.x", handler: "index.mjs", launcherType: "Nodejs" }),
);

// 3. Routes: /api/* -> the function, everything else -> static files / SPA
writeFileSync(
  join(out, "config.json"),
  JSON.stringify({
    version: 3,
    routes: [
      { src: "/api/.*", dest: "/api/index" },
      { handle: "filesystem" },
      { src: "/(.*)", dest: "/index.html" },
    ],
  }),
);
console.log("Vercel Build Output ready in .vercel/output");
