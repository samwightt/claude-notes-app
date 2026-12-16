import { afterEach, describe, expect, it, vi } from "vite-plus/test";

describe("getStorage", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("keeps one S3 instance", async () => {
    vi.stubEnv("S3_ENDPOINT", "http://localhost:9000");
    vi.stubEnv("S3_ACCESS_KEY", "a");
    vi.stubEnv("S3_SECRET_KEY", "b");
    vi.stubEnv("S3_BUCKET", "bkt");
    const { getStorage } = await import("./index");
    expect(getStorage()).toBe(getStorage());
  });

  it("requires S3 settings otherwise", async () => {
    vi.stubEnv("S3_ENDPOINT", "");
    const { getStorage } = await import("./index");
    expect(() => getStorage()).toThrow("S3_ENDPOINT is not set");
  });
});
