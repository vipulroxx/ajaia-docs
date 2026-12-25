import { existsSync } from "node:fs";
import path from "node:path";
import { createApp } from "./app.ts";
import { openDb } from "./db.ts";

if (existsSync(".env")) process.loadEnvFile(".env");

const production = process.env.NODE_ENV === "production";
// `npm start` on a laptop is fine without these; a real host must set them.
const hosted = production && Boolean(process.env.RENDER);
if (hosted && !(process.env.DATABASE_URL && process.env.SESSION_SECRET)) {
  throw new Error("DATABASE_URL and SESSION_SECRET must be set when hosted.");
}
if (!process.env.SESSION_SECRET) console.warn("SESSION_SECRET is not set: using an insecure development secret.");

const db = await openDb({ url: process.env.DATABASE_URL, dataDir: path.resolve(process.env.DATA_DIR || ".data") });
const app = createApp({
  db,
  sessionSecret: process.env.SESSION_SECRET || "development-only-secret",
  secureCookie: hosted,
  clientDir: production ? path.resolve("dist/client") : undefined,
});

const port = Number(process.env.PORT || 3001);
const server = app.listen(port, () => console.log(`Ajaia Docs is running on http://localhost:${port}`));

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => server.close(() => void db.close().then(() => process.exit(0))));
}
