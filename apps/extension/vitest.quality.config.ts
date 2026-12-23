import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { include: ["quality/live.ts"], testTimeout: 240_000 },
});
