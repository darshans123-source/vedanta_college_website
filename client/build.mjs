// Standalone client bundler (replaces the old @hatch/space-sdk/build shim).
//
// Bundles `client/index.html` to `client/dist/` with Bun.build + the
// Tailwind v4 Bun plugin, in production mode. Asset naming matches the
// previous build: hashed assets under `assets/`, entry files at the root.
// Bun emits imported-asset URLs as bare `./<name>-<hash>.<ext>`; those are
// re-prefixed to `./assets/...` so the browser resolves them correctly
// (same fix the SDK's buildClient applied).
//
// Run with: bun run build:client   (or `bun ./client/build.mjs` directly)

import { basename } from "node:path";
import { cpSync, copyFileSync, existsSync } from "node:fs";
import tailwindPlugin from "bun-plugin-tailwind";

const ENTRY = "./client/index.html";
const OUTDIR = "./client/dist";

if (typeof Bun === "undefined" || typeof Bun.build !== "function") {
  throw new Error("client/build.mjs must run under Bun");
}

await Bun.$`rm -rf ${OUTDIR}`;

const result = await Bun.build({
  entrypoints: [ENTRY],
  outdir: OUTDIR,
  minify: true,
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
  },
  naming: {
    asset: "assets/[name]-[hash].[ext]",
    chunk: "assets/[name]-[hash].[ext]",
    entry: "[name].[ext]",
  },
  plugins: [tailwindPlugin],
});

if (!result.success) {
  for (const log of result.logs) {
    console.error(log);
  }
  throw new Error("client build failed; see logged diagnostics");
}

const assetFiles = result.outputs
  .filter((output) => output.kind === "asset")
  .map((output) => basename(output.path));

for (const output of result.outputs) {
  if (!/\.(js|css|html)$/.test(output.path)) continue;
  let text = await output.text();
  let changed = false;
  for (const name of assetFiles) {
    const bare = `./${name}`;
    if (text.includes(bare)) {
      text = text.split(bare).join(`./assets/${name}`);
      changed = true;
    }
  }
  if (changed) await Bun.write(output.path, text);
}

// Static SEO files: Bun.build does not copy `client/public/` — copy it to
// the dist root so robots.txt / sitemap.xml are served, and publish the
// college logo as og-logo.jpg (the file already lives in the repo at
// client/src/assets/college-logo.jpg, so no binary push is needed).
if (existsSync("./client/public")) {
  cpSync("./client/public", OUTDIR, { recursive: true });
}
copyFileSync("./client/src/assets/college-logo.jpg", `${OUTDIR}/og-logo.jpg`);

console.log(`Client built to ${OUTDIR}`);
