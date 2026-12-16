import { vi } from "vite-plus/test";
import { resetConfig } from "./config";

export const testEnv: Record<string, string> = {
  DATABASE_URL: "postgres://example/db",
  S3_ENDPOINT: "http://localhost:9000",
  S3_ACCESS_KEY: "access",
  S3_SECRET_KEY: "secret",
  S3_BUCKET: "bucket",
  BETTER_AUTH_SECRET: "test-secret-test-secret-test-secret-1234",
  ORIGIN: "http://localhost:5173",
  PASSKEY_RP_ID: "localhost",
  PASSWORD_AUTH: "on",
  CLIENT_IP_HEADER: "x-forwarded-for",
  BODY_SIZE_LIMIT: "53477376",
};

export function stubConfigEnv(overrides: Record<string, string> = {}) {
  for (const [name, value] of Object.entries({ ...testEnv, ...overrides })) {
    vi.stubEnv(name, value);
  }
  resetConfig();
}
