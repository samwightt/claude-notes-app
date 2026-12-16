import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  workers: 1,
  webServer: [
    { command: "pnpm exec tsx e2e/pglite-server.ts", port: 5433 },
    {
      command: "vp build && vp preview --port 4173",
      port: 4173,
      env: {
        DATABASE_URL: "postgres://postgres:postgres@127.0.0.1:5433/postgres?sslmode=disable",
        BETTER_AUTH_SECRET: "test-secret-test-secret-test-secret-1234",
        ORIGIN: "http://localhost:4173",
        STORAGE: "memory",
      },
    },
  ],
  use: {
    baseURL: "http://localhost:4173",
    launchOptions: { executablePath: process.env.PW_CHROMIUM },
  },
});
