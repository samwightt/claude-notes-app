import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { resetConfig } from "./config";
import { testEnv } from "./test-env";

const webOnly = [
  "BETTER_AUTH_SECRET",
  "ORIGIN",
  "PASSKEY_RP_ID",
  "UPLOAD_MAX_BYTES",
  "BODY_SIZE_LIMIT",
];

describe("worker process configuration", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
    resetConfig();
  });

  it("loads the worker's modules with no web-only variables set", async () => {
    for (const [name, value] of Object.entries(testEnv)) {
      vi.stubEnv(name, webOnly.includes(name) ? "" : value);
    }
    resetConfig();
    vi.resetModules();

    const { taskList } = await import("./jobs/tasks");
    await import("./db");
    await import("./jobs/queue");
    const { getStorage } = await import("./storage");
    const { duplicateDistance } = await import("./images/duplicates");

    expect(Object.keys(taskList).length).toBeGreaterThan(0);
    expect(getStorage()).toBeDefined();
    expect(duplicateDistance()).toBe(6);
  });
});
