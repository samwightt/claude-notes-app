import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { stubConfigEnv } from "../test-env";

describe("getStorage", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("keeps one S3 instance", async () => {
    stubConfigEnv();
    const { getStorage } = await import("./index");
    expect(getStorage()).toBe(getStorage());
  });

  it("requires S3 settings otherwise", async () => {
    stubConfigEnv({ S3_ENDPOINT: "" });
    const { getStorage } = await import("./index");
    expect(() => getStorage()).toThrow("S3_ENDPOINT is required");
  });
});
