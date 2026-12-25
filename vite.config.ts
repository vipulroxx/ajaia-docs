import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  root: "client",
  plugins: [react()],
  build: { outDir: "../dist/client", emptyOutDir: true, chunkSizeWarningLimit: 900 },
  server: { port: 5173, proxy: { "/api": "http://localhost:3001" } },
  test: { root: ".", include: ["tests/**/*.test.ts"], environment: "node", testTimeout: 20_000, hookTimeout: 30_000 },
});
