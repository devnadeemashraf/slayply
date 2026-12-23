import { defineConfig } from "vitest/config";

// Real-browser tests: slower than the unit tests and in need of Chromium, so they run on their own.
export default defineConfig({
  test: { include: ["e2e/**/*.test.ts"], testTimeout: 30_000, hookTimeout: 60_000 },
});
