import { describe, expect, it, vi } from "vite-plus/test";

import { stubConfigEnv } from "./lib/server/test-env";

const run = vi.fn<(...args: unknown[]) => Promise<{ promise: Promise<void> }>>();
const enqueueMissingHashes = vi.fn<(...args: unknown[]) => Promise<number>>();
const enqueueHash = vi.fn<(id: string) => Promise<void>>();
const db = { name: "db" };
const taskList = { "generate-thumbnail": () => {}, "recognize-text": () => {} };

vi.mock("graphile-worker", () => ({ run }));
vi.mock("./lib/server/db", () => ({ db }));
vi.mock("./lib/server/jobs/tasks", () => ({ taskList }));
vi.mock("./lib/server/jobs/queue", () => ({
  enqueueHash,
  SWEEP_TASK: "sweep-thumbnails",
  OCR_SWEEP_TASK: "sweep-ocr",
  PURGE_INVITES_TASK: "purge-invites",
  PURGE_SIGN_IN_EVENTS_TASK: "purge-sign-in-events",
  PURGE_TRASH_TASK: "purge-trash",
  BACKUP_TASK: "backup",
}));
vi.mock("./lib/server/jobs/hash-image", () => ({ enqueueMissingHashes }));

describe("worker", () => {
  it("runs the task list and backfills duplicate hashes before waiting on the runner", async () => {
    run.mockResolvedValue({ promise: Promise.resolve() });
    enqueueMissingHashes.mockResolvedValue(3);
    vi.spyOn(console, "log").mockImplementation(() => {});
    stubConfigEnv();
    await import("./worker");
    expect(run).toHaveBeenCalledWith({
      connectionString: "postgres://example/db",
      concurrency: 2,
      taskList,
      crontab:
        "*/15 * * * * sweep-thumbnails\n*/15 * * * * sweep-ocr\n17 3 * * * purge-invites\n23 3 * * * purge-sign-in-events\n29 3 * * * purge-trash",
    });
    expect(enqueueMissingHashes).toHaveBeenCalledWith(db, enqueueHash);
  });

  it("keeps running when the backfill fails", async () => {
    vi.resetModules();
    run.mockResolvedValue({ promise: Promise.resolve() });
    enqueueMissingHashes.mockRejectedValue(new Error("down"));
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await import("./worker");
    expect(error).toHaveBeenCalled();
  });

  it("schedules the nightly backup only when BACKUP_DIR is set", async () => {
    vi.resetModules();
    run.mockClear();
    run.mockResolvedValue({ promise: Promise.resolve() });
    enqueueMissingHashes.mockResolvedValue(0);
    stubConfigEnv({ BACKUP_DIR: "/backups" });
    await import("./worker");
    expect(run.mock.calls[0][0]).toMatchObject({
      crontab: expect.stringMatching(/purge-trash\n41 3 \* \* \* backup$/),
    });
  });
});
