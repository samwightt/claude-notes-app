import { afterEach, describe, expect, it, vi } from "vite-plus/test";

describe("getStorage", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("uses in-memory storage when STORAGE=memory and keeps one instance", async () => {
    vi.stubEnv("STORAGE", "memory");
    const { getStorage } = await import("./index");
    const storage = getStorage();
    await storage.put("k", new Uint8Array([1]), "image/png");
    expect(getStorage()).toBe(storage);
    expect((await getStorage().get("k"))?.size).toBe(1);
  });

  it("requires S3 settings otherwise", async () => {
    vi.stubEnv("STORAGE", "");
    vi.stubEnv("S3_ENDPOINT", "");
    const { getStorage } = await import("./index");
    expect(() => getStorage()).toThrow("S3_ENDPOINT is not set");
  });

  it("prefers storage set explicitly", async () => {
    vi.stubEnv("STORAGE", "memory");
    const { getStorage, setStorage } = await import("./index");
    const other = { put: vi.fn<() => void>(), get: vi.fn<() => void>() } as never;
    setStorage(other);
    expect(getStorage()).toBe(other);
  });
});
