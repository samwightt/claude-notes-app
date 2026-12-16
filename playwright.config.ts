import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  workers: 1,
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  webServer: [
    { command: "pnpm exec tsx e2e/pglite-server.ts", port: 5433 },
    { command: "pnpm exec tsx e2e/fake-s3.ts", port: 9100 },
    {
      command: "vp build && vp preview --port 4173",
      port: 4173,
      env: {
        DATABASE_URL:
          "postgres://postgres:e2e-postgres-password@127.0.0.1:5433/postgres?sslmode=disable",
        BETTER_AUTH_SECRET: "test-secret-test-secret-test-secret-1234",
        ORIGIN: "http://localhost:4173",
        S3_ENDPOINT: "http://127.0.0.1:9100",
        S3_ACCESS_KEY: "e2e-access-key",
        S3_SECRET_KEY: "e2e-secret-key",
        S3_BUCKET: "magpie-e2e",
        PASSKEY_RP_ID: "localhost",
        PASSWORD_AUTH: "on",
        CLIENT_IP_HEADER: "x-test-client-ip",
        BODY_SIZE_LIMIT: "53477376",
      },
    },
  ],
  use: {
    baseURL: "http://localhost:4173",
    launchOptions: { executablePath: process.env.PW_CHROMIUM },
  },
});
