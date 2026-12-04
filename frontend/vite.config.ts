/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const webPort = Number(process.env.ACCOUNTABLE_WEB_PORT ?? 5173);
const apiPort = Number(process.env.ACCOUNTABLE_API_PORT ?? 8000);

export default defineConfig({
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: webPort,
    strictPort: true,
    proxy: {
      // When the backend is down, Vite answers the proxied request with 502,
      // which lib/api.ts turns into the "server isn't responding" message (UI-6).
      "/api": { target: `http://127.0.0.1:${apiPort}`, changeOrigin: true },
    },
  },
  test: {
    include: ["src/**/*.test.{ts,tsx}"],
    environment: "node",
    // PERF-4: a test that takes a second here would be far slower on CI's machine, which
    // keeps Vitest's own limit.
    testTimeout: process.env.CI ? 5_000 : 1_000,
    coverage: {
      // Every source file counts, whether or not a test loads it.
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/**/*.test.{ts,tsx}", "src/test/**"],
      reporter: [["text", { skipFull: true }]],
      thresholds: { statements: 80, branches: 80, functions: 80, lines: 80 },
    },
  },
});
