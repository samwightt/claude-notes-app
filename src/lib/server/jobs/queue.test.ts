import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const addJob = vi.fn<(...args: unknown[]) => Promise<void>>();
const query = vi.fn<(...args: unknown[]) => Promise<{ rowCount: number }>>();
const withPgClient = vi.fn<(use: (client: { query: typeof query }) => unknown) => unknown>((use) =>
  use({ query }),
);
const makeWorkerUtils =
  vi.fn<
    (...args: unknown[]) => Promise<{ addJob: typeof addJob; withPgClient: typeof withPgClient }>
  >();

vi.mock("graphile-worker", () => ({ makeWorkerUtils }));

import { stubConfigEnv } from "../test-env";

const {
  enqueueFetchLink,
  enqueueHash,
  enqueueOcr,
  enqueueThumbnail,
  OCR_MAX_ATTEMPTS,
  OCR_TASK,
  repairOcr,
  repairThumbnail,
  FETCH_LINK_MAX_ATTEMPTS,
  FETCH_LINK_TASK,
  HASH_MAX_ATTEMPTS,
  HASH_TASK,
  THUMBNAIL_MAX_ATTEMPTS,
  THUMBNAIL_TASK,
} = await import("./queue");

describe("enqueueThumbnail", () => {
  beforeEach(() => {
    addJob.mockReset().mockResolvedValue();
    makeWorkerUtils.mockReset().mockResolvedValue({ addJob, withPgClient });
    stubConfigEnv();
  });

  it("adds a keyed, retried job and reuses one utils instance", async () => {
    await enqueueThumbnail("a", "u");
    await enqueueThumbnail("b", "u");
    expect(makeWorkerUtils).toHaveBeenCalledTimes(1);
    expect(makeWorkerUtils).toHaveBeenCalledWith({ connectionString: "postgres://example/db" });
    expect(addJob).toHaveBeenNthCalledWith(
      1,
      THUMBNAIL_TASK,
      { itemId: "a", userId: "u" },
      { jobKey: `${THUMBNAIL_TASK}:a`, maxAttempts: THUMBNAIL_MAX_ATTEMPTS },
    );
    expect(addJob).toHaveBeenNthCalledWith(
      2,
      THUMBNAIL_TASK,
      { itemId: "b", userId: "u" },
      expect.anything(),
    );
  });
});

describe("enqueueHash", () => {
  it("adds a keyed, retried hash job", async () => {
    addJob.mockReset().mockResolvedValue();
    makeWorkerUtils.mockReset().mockResolvedValue({ addJob, withPgClient });
    await enqueueHash("a", "u");
    expect(addJob).toHaveBeenCalledWith(
      HASH_TASK,
      { itemId: "a", userId: "u" },
      { jobKey: `${HASH_TASK}:a`, maxAttempts: HASH_MAX_ATTEMPTS },
    );
  });
});

describe("enqueueFetchLink", () => {
  it("adds a keyed, retried fetch job", async () => {
    addJob.mockReset().mockResolvedValue();
    makeWorkerUtils.mockReset().mockResolvedValue({ addJob, withPgClient });
    await enqueueFetchLink("a", "u");
    expect(addJob).toHaveBeenCalledWith(
      FETCH_LINK_TASK,
      { itemId: "a", userId: "u" },
      { jobKey: `${FETCH_LINK_TASK}:a`, maxAttempts: FETCH_LINK_MAX_ATTEMPTS },
    );
  });
});

describe("repairThumbnail", () => {
  beforeEach(() => {
    addJob.mockReset().mockResolvedValue();
    query.mockReset();
    makeWorkerUtils.mockReset().mockResolvedValue({ addJob, withPgClient });
    stubConfigEnv();
  });

  it("leaves a job that is running or still has attempts left alone", async () => {
    query.mockResolvedValue({ rowCount: 1 });
    expect(await repairThumbnail("a", "u")).toBe(false);
    expect(query).toHaveBeenCalledWith(expect.stringContaining("attempts < max_attempts"), [
      `${THUMBNAIL_TASK}:a`,
    ]);
    expect(addJob).not.toHaveBeenCalled();
  });

  it("re-enqueues when the job is gone or exhausted", async () => {
    query.mockResolvedValue({ rowCount: 0 });
    expect(await repairThumbnail("a", "u")).toBe(true);
    expect(addJob).toHaveBeenCalledWith(
      THUMBNAIL_TASK,
      { itemId: "a", userId: "u" },
      expect.anything(),
    );
  });
});

describe("enqueueThumbnail after a failed connection", () => {
  it("tries to connect again on the next call", async () => {
    vi.resetModules();
    const fresh = await import("./queue");
    makeWorkerUtils.mockReset().mockRejectedValueOnce(new Error("down"));
    makeWorkerUtils.mockResolvedValue({ addJob, withPgClient });
    await expect(fresh.enqueueThumbnail("a", "u")).rejects.toThrow("down");
    await expect(fresh.enqueueThumbnail("a", "u")).resolves.toBeUndefined();
  });
});

describe("enqueueOcr", () => {
  beforeEach(() => {
    addJob.mockReset().mockResolvedValue();
    makeWorkerUtils.mockReset().mockResolvedValue({ addJob, withPgClient });
    stubConfigEnv({ OCR_URL: "http://ocr:8866" });
  });

  it("adds nothing when OCR is not configured", async () => {
    vi.unstubAllEnvs();
    stubConfigEnv();
    expect(await enqueueOcr("a", "u1")).toBe(false);
    expect(addJob).not.toHaveBeenCalled();
  });

  it("adds a keyed, retried OCR job", async () => {
    expect(await enqueueOcr("a", "u1")).toBe(true);
    expect(addJob).toHaveBeenCalledWith(
      OCR_TASK,
      { itemId: "a", userId: "u1" },
      { jobKey: `${OCR_TASK}:a`, maxAttempts: OCR_MAX_ATTEMPTS },
    );
  });

  it("propagates queue failures to the caller", async () => {
    addJob.mockRejectedValue(new Error("db down"));
    await expect(enqueueOcr("a", "u1")).rejects.toThrow("db down");
  });
});

describe("repairOcr", () => {
  beforeEach(() => {
    addJob.mockReset().mockResolvedValue();
    query.mockReset();
    makeWorkerUtils.mockReset().mockResolvedValue({ addJob, withPgClient });
    stubConfigEnv({ OCR_URL: "http://ocr:8866" });
  });

  it("leaves a live OCR job alone", async () => {
    query.mockResolvedValue({ rowCount: 1 });
    expect(await repairOcr("a", "u")).toBe(false);
    expect(query).toHaveBeenCalledWith(expect.stringContaining("attempts < max_attempts"), [
      `${OCR_TASK}:a`,
    ]);
    expect(addJob).not.toHaveBeenCalled();
  });

  it("re-enqueues when the job is gone or exhausted", async () => {
    query.mockResolvedValue({ rowCount: 0 });
    expect(await repairOcr("a", "u")).toBe(true);
    expect(addJob).toHaveBeenCalledWith(OCR_TASK, { itemId: "a", userId: "u" }, expect.anything());
  });

  it("enqueues nothing when OCR is not configured", async () => {
    vi.unstubAllEnvs();
    stubConfigEnv();
    query.mockResolvedValue({ rowCount: 0 });
    expect(await repairOcr("a", "u")).toBe(false);
    expect(addJob).not.toHaveBeenCalled();
  });
});
