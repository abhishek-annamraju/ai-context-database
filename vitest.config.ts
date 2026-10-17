import { defineConfig } from "vitest/config";
import path from "node:path";

const TEST_DB = process.env.TEST_DATABASE_URL || "postgres://ctx:ctx@localhost:5432/ctxdb_test";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname) } },
  test: {
    include: ["tests/**/*.test.ts"],
    globalSetup: ["tests/global-setup.ts"],
    testTimeout: 60_000,
    hookTimeout: 180_000,
    fileParallelism: false,
    env: {
      CONTEXT_DB_OFFLINE: "1",
      DATABASE_URL: TEST_DB,
      SESSION_SECRET: "test-secret-0123456789abcdef",
      ADMIN_EMAIL: "admin@test.local",
      ADMIN_PASSWORD: "admin-password",
    },
  },
});
