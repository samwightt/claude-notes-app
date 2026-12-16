import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const addJob = vi.fn<(...args: unknown[]) => Promise<void>>();
const makeWorkerUtils = vi.fn<(...args: unknown[]) => Promise<{ addJob: typeof addJob }>>();

vi.mock("graphile-worker", () => ({ makeWorkerUtils }));

const {
  enqueueHash,
  enqueueOcr,
  enqueueThumbnail,
  OCR_MAX_ATTEMPTS,
  OCR_TASK,
  HASH_MAX_ATTEMPTS,
  HASH_TASK,
  THUMBNAIL_MAX_ATTEMPTS,
  THUMBNAIL_TASK,
} = await import("./queue");

describe("enqueueThumbnail", () => {
  beforeEach(() => {
    addJob.mockReset().mockResolvedValue();
    makeWorkerUtils.mockReset().mockResolvedValue({ addJob });
    vi.stubEnv("DATABASE_URL", "postgres://example/db");
  });

  it("adds a keyed, retried job and reuses one utils instance", async () => {
    await enqueueThumbnail("a");
    await enqueueThumbnail("b");
    expect(makeWorkerUtils).toHaveBeenCalledTimes(1);
    expect(makeWorkerUtils).toHaveBeenCalledWith({ connectionString: "postgres://example/db" });
    expect(addJob).toHaveBeenNthCalledWith(
      1,
      THUMBNAIL_TASK,
      { itemId: "a" },
      { jobKey: `${THUMBNAIL_TASK}:a`, maxAttempts: THUMBNAIL_MAX_ATTEMPTS },
    );
    expect(addJob).toHaveBeenNthCalledWith(2, THUMBNAIL_TASK, { itemId: "b" }, expect.anything());
  });
});

describe("enqueueHash", () => {
  it("adds a keyed, retried hash job", async () => {
    addJob.mockReset().mockResolvedValue();
    makeWorkerUtils.mockReset().mockResolvedValue({ addJob });
    await enqueueHash("a");
    expect(addJob).toHaveBeenCalledWith(
      HASH_TASK,
      { itemId: "a" },
      { jobKey: `${HASH_TASK}:a`, maxAttempts: HASH_MAX_ATTEMPTS },
    );
  });
});

describe("enqueueThumbnail after a failed connection", () => {
  it("tries to connect again on the next call", async () => {
    vi.resetModules();
    const fresh = await import("./queue");
    makeWorkerUtils.mockReset().mockRejectedValueOnce(new Error("down"));
    makeWorkerUtils.mockResolvedValue({ addJob });
    await expect(fresh.enqueueThumbnail("a")).rejects.toThrow("down");
    await expect(fresh.enqueueThumbnail("a")).resolves.toBeUndefined();
  });
});

describe("enqueueOcr", () => {
  it("adds a keyed, retried OCR job", async () => {
    addJob.mockReset().mockResolvedValue();
    makeWorkerUtils.mockReset().mockResolvedValue({ addJob });
    await enqueueOcr("a");
    expect(addJob).toHaveBeenCalledWith(
      OCR_TASK,
      { itemId: "a" },
      { jobKey: `${OCR_TASK}:a`, maxAttempts: OCR_MAX_ATTEMPTS },
    );
  });

  it("propagates queue failures to the caller", async () => {
    addJob.mockReset().mockRejectedValue(new Error("db down"));
    await expect(enqueueOcr("a")).rejects.toThrow("db down");
  });
});
