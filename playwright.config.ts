import { defineConfig } from "@playwright/test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

// Runs the production build against a throwaway database.
export default defineConfig({
  testDir: "e2e",
  workers: 1,
  use: { baseURL: "http://localhost:3100", channel: "chrome", trace: "retain-on-failure" },
  webServer: {
    command: "npm run build && npm start",
    url: "http://localhost:3100/api/health",
    env: { PORT: "3100", DATABASE_URL: "", DATA_DIR: mkdtempSync(path.join(tmpdir(), "ajaia-e2e-")) },
    timeout: 60_000,
  },
});
