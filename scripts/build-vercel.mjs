// Lays out the app the way Vercel expects a finished build:
// static files from the browser app, plus one function that answers /api.
// https://vercel.com/docs/build-output-api
import { build } from "esbuild";
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { build as buildClient } from "vite";

const out = ".vercel/output";
const fn = `${out}/functions/api.func`;
const writeJson = (file, value) => writeFileSync(file, JSON.stringify(value, null, 2));

await buildClient();
rmSync(out, { recursive: true, force: true });
mkdirSync(fn, { recursive: true });
cpSync("dist/client", `${out}/static`, { recursive: true });

await build({
  entryPoints: ["server/vercel.ts"],
  outfile: `${fn}/index.js`,
  bundle: true,
  platform: "node",
  target: "node22",
  format: "cjs",
  footer: { js: "module.exports = module.exports.default;" },
  // Optional parts that a hosted server never loads.
  external: ["@electric-sql/pglite", "pg-native"],
});

writeJson(`${fn}/package.json`, { type: "commonjs" });
writeJson(`${fn}/.vc-config.json`, {
  runtime: "nodejs22.x",
  handler: "index.js",
  launcherType: "Nodejs",
  shouldAddHelpers: false,
  maxDuration: 30,
});
writeJson(`${out}/config.json`, {
  version: 3,
  routes: [
    { src: "/api(?:/.*)?", dest: "/api" },
    { src: "/assets/.*", headers: { "Cache-Control": "public, max-age=31536000, immutable" }, continue: true },
    { src: "/.*", headers: { "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "same-origin" }, continue: true },
    { handle: "filesystem" },
    { src: "/.*", dest: "/index.html" },
  ],
});
