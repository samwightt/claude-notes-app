import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  webServer: {
    command: "vp build && vp preview --port 4173",
    port: 4173,
    env: {
      DATABASE_URL: process.env.DATABASE_URL ?? "pglite://",
      BETTER_AUTH_SECRET:
        process.env.BETTER_AUTH_SECRET ?? "test-secret-test-secret-test-secret-1234",
      ORIGIN: "http://localhost:4173",
    },
  },
  use: {
    launchOptions: { executablePath: process.env.PW_CHROMIUM },
    baseURL: "http://localhost:4173",
  },
});
