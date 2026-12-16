import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { stubConfigEnv } from "../test-env";

const generateThumbnail = vi.fn<(...args: unknown[]) => Promise<boolean>>();
const storage = { name: "storage" };
const db = { name: "db" };

vi.mock("../db", () => ({ db }));
vi.mock("../storage", () => ({ getStorage: () => storage }));
const recognizeItemText = vi.fn<(...args: unknown[]) => Promise<boolean>>();
const ocr = { name: "ocr" };
const fetchLink = vi.fn<(...args: unknown[]) => Promise<string>>();
const hashImage = vi.fn<(...args: unknown[]) => Promise<boolean>>();
const sweepMissingThumbnails = vi.fn<(...args: unknown[]) => Promise<unknown>>();
const purgeTrash = vi.fn<(...args: unknown[]) => Promise<number>>();
const purgeInvites = vi.fn<(...args: unknown[]) => Promise<number>>();
const purgeSignInEvents = vi.fn<(...args: unknown[]) => Promise<number>>();
const runBackup = vi.fn<(...args: unknown[]) => Promise<unknown>>();
const sweepMissingOcr = vi.fn<(...args: unknown[]) => Promise<unknown>>();
const repairOcr = vi.fn<(id: string, userId: string) => Promise<boolean>>();
const repairThumbnail = vi.fn<(id: string, userId: string) => Promise<boolean>>();

vi.mock("./thumbnail", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./thumbnail")>()),
  generateThumbnail,
}));
vi.mock("./ocr", () => ({ recognizeItemText }));
vi.mock("../ocr", () => ({ getOcr: () => ocr }));
vi.mock("./fetch-link", () => ({ fetchLink }));
vi.mock("./hash-image", () => ({ hashImage }));
vi.mock("../auth/purge-invites", () => ({ purgeInvites }));
vi.mock("../auth/sign-in-activity", () => ({ purgeSignInEvents }));
vi.mock("./purge-trash", () => ({ purgeTrash }));
vi.mock("../backup/run", () => ({ runBackup }));
vi.mock("./sweep", () => ({ sweepMissingThumbnails, sweepMissingOcr }));
const trackRun = vi.fn<(db: unknown, task: string, run: () => Promise<unknown>) => Promise<void>>(
  async (_db, _task, run) => {
    await run();
  },
);
vi.mock("./runs", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./runs")>()),
  trackRun,
}));
vi.mock("./queue", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./queue")>()),
  repairThumbnail,
  repairOcr,
}));

const { taskList } = await import("./tasks");
const {
  FETCH_LINK_TASK,
  OCR_SWEEP_TASK,
  OCR_TASK,
  THUMBNAIL_TASK,
  SWEEP_TASK,
  PURGE_INVITES_TASK,
  PURGE_SIGN_IN_EVENTS_TASK,
  PURGE_TRASH_TASK,
} = await import("./queue");
const { UnprocessableImageError } = await import("../images/loader");
const task = taskList[THUMBNAIL_TASK] as (payload: unknown, helpers: unknown) => Promise<void>;

describe("thumbnail task", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    generateThumbnail.mockReset().mockResolvedValue(true);
  });

  it("generates the thumbnail for the payload's item", async () => {
    await task({ itemId: "abc", userId: "u" }, {});
    expect(generateThumbnail).toHaveBeenCalledWith("abc", "u", { db, storage });
  });

  it("drops malformed payloads instead of retrying them", async () => {
    await task({ nope: 1 }, {});
    await task(null, {});
    await task({ itemId: "abc" }, {});
    await task({ userId: "u" }, {});
    expect(generateThumbnail).not.toHaveBeenCalled();
  });

  it("logs a dropped payload", async () => {
    await task({ nope: 1 }, {});
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining("invalid payload"), {
      nope: 1,
    });
  });

  it("logs the item id when the item is unknown or not an image", async () => {
    generateThumbnail.mockResolvedValue(false);
    await task({ itemId: "abc", userId: "u" }, {});
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining("abc"));
  });

  it("completes the job and logs when the image can never be decoded", async () => {
    generateThumbnail.mockRejectedValue(new UnprocessableImageError("abc", "corrupt"));
    await expect(task({ itemId: "abc", userId: "u" }, {})).resolves.toBeUndefined();
    expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining("abc"),
      expect.any(UnprocessableImageError),
    );
  });

  it("lets failures through so the job is retried", async () => {
    generateThumbnail.mockImplementation(async () => {
      throw new Error("boom");
    });
    await expect(task({ itemId: "abc", userId: "u" }, {})).rejects.toThrow("boom");
  });
});

describe("hash task", () => {
  const hashTask = taskList["hash-image"] as (payload: unknown, helpers: unknown) => Promise<void>;

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    hashImage.mockReset().mockResolvedValue(true);
  });

  it("hashes the payload's item", async () => {
    await hashTask({ itemId: "abc", userId: "u" }, {});
    expect(hashImage).toHaveBeenCalledWith("abc", "u", { db, storage });
  });

  it("drops malformed payloads and lets failures retry", async () => {
    await hashTask({ nope: 1 }, {});
    await hashTask({ itemId: "abc" }, {});
    expect(hashImage).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith("Dropping hash-image job with an invalid payload", {
      nope: 1,
    });
    hashImage.mockRejectedValue(new Error("boom"));
    await expect(hashTask({ itemId: "abc", userId: "u" }, {})).rejects.toThrow("boom");
  });
});

describe("sweep task", () => {
  it("sweeps with the real enqueue function", async () => {
    sweepMissingThumbnails.mockResolvedValue({ checked: 3, enqueued: 1, failed: 0, abandoned: 0 });
    await (taskList[SWEEP_TASK] as (p: unknown, h: unknown) => Promise<void>)({}, {});
    expect(sweepMissingThumbnails).toHaveBeenCalledWith({
      db,
      storage,
      enqueue: repairThumbnail,
    });
    expect(trackRun).toHaveBeenCalledWith(db, SWEEP_TASK, expect.any(Function));
  });
});

describe("ocr task", () => {
  const ocrTask = taskList[OCR_TASK] as (payload: unknown, helpers: unknown) => Promise<void>;

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    stubConfigEnv({ OCR_URL: "http://ocr:8866" });
    recognizeItemText.mockReset().mockResolvedValue(true);
  });

  it("recognizes text for the payload's item with the configured engine", async () => {
    await ocrTask({ itemId: "abc", userId: "u1" }, {});
    expect(recognizeItemText).toHaveBeenCalledWith("abc", "u1", { db, storage, ocr });
  });

  it("logs and drops malformed payloads", async () => {
    await ocrTask({ nope: 1 }, {});
    expect(recognizeItemText).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining(OCR_TASK), { nope: 1 });
  });

  it("completes without running when OCR is not configured", async () => {
    vi.unstubAllEnvs();
    stubConfigEnv();
    await expect(ocrTask({ itemId: "abc", userId: "u1" }, {})).resolves.toBeUndefined();
    expect(recognizeItemText).not.toHaveBeenCalled();
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining("OCR_URL"));
  });

  it("completes the job and logs when the image can never be decoded", async () => {
    recognizeItemText.mockRejectedValue(new UnprocessableImageError("abc", "corrupt"));
    await expect(ocrTask({ itemId: "abc", userId: "u1" }, {})).resolves.toBeUndefined();
    expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining("abc"),
      expect.any(UnprocessableImageError),
    );
  });

  it("lets failures through so the job is retried", async () => {
    recognizeItemText.mockRejectedValue(new Error("service down"));
    await expect(ocrTask({ itemId: "abc", userId: "u1" }, {})).rejects.toThrow("service down");
  });
});

describe("ocr sweep task", () => {
  const sweepTask = taskList[OCR_SWEEP_TASK] as (p: unknown, h: unknown) => Promise<void>;

  beforeEach(() => {
    trackRun.mockClear();
    sweepMissingOcr
      .mockReset()
      .mockResolvedValue({ checked: 0, enqueued: 0, failed: 0, abandoned: 0 });
  });

  it("sweeps with the OCR repair function", async () => {
    stubConfigEnv({ OCR_URL: "http://ocr:8866" });
    await sweepTask({}, {});
    expect(sweepMissingOcr).toHaveBeenCalledWith({ db, enqueue: repairOcr });
    expect(trackRun).toHaveBeenCalledWith(db, OCR_SWEEP_TASK, expect.any(Function));
  });

  it("does nothing when OCR is not configured", async () => {
    vi.unstubAllEnvs();
    stubConfigEnv();
    await sweepTask({}, {});
    expect(sweepMissingOcr).not.toHaveBeenCalled();
    expect(trackRun).not.toHaveBeenCalled();
  });

  it("records a summary of the sweep result", async () => {
    stubConfigEnv({ OCR_URL: "http://ocr:8866" });
    sweepMissingOcr.mockResolvedValue({ checked: 5, enqueued: 2, failed: 1, abandoned: 0 });
    await sweepTask({}, {});
    const recorded = trackRun.mock.calls.at(-1)![2];
    expect(await recorded()).toBe("2 re-enqueued of 5 checked, 1 errors, 0 given up");
  });
});

describe("purge invites task", () => {
  it("purges old invites from the database", async () => {
    purgeInvites.mockResolvedValue(2);
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    await (taskList[PURGE_INVITES_TASK] as (p: unknown, h: unknown) => Promise<void>)({}, {});
    expect(purgeInvites).toHaveBeenCalledWith(db);
    expect(log).toHaveBeenCalledWith("Purged 2 old invites");
    expect(trackRun).toHaveBeenCalledWith(db, PURGE_INVITES_TASK, expect.any(Function));
  });
});

describe("purge sign-in events task", () => {
  it("purges old sign-in events from the database", async () => {
    purgeSignInEvents.mockResolvedValue(3);
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    await (taskList[PURGE_SIGN_IN_EVENTS_TASK] as (p: unknown, h: unknown) => Promise<void>)(
      {},
      {},
    );
    expect(purgeSignInEvents).toHaveBeenCalledWith(db);
    expect(log).toHaveBeenCalledWith("Purged 3 old sign-in events");
    expect(trackRun).toHaveBeenCalledWith(db, PURGE_SIGN_IN_EVENTS_TASK, expect.any(Function));
  });
});

describe("purge trash task", () => {
  it("purges expired trashed images with the shared db and storage", async () => {
    purgeTrash.mockResolvedValue(2);
    vi.spyOn(console, "log").mockImplementation(() => {});
    await (taskList[PURGE_TRASH_TASK] as (p: unknown, h: unknown) => Promise<void>)({}, {});
    expect(purgeTrash).toHaveBeenCalledWith({ db, storage });
    expect(trackRun).toHaveBeenCalledWith(db, PURGE_TRASH_TASK, expect.any(Function));
    expect(await trackRun.mock.calls.at(-1)![2]()).toBe("2 removed");
  });
});

describe("fetch-link task", () => {
  const run = taskList[FETCH_LINK_TASK] as (payload: unknown, helpers: unknown) => Promise<void>;
  const helpers = (attempts: number, max_attempts = 5) => ({ job: { attempts, max_attempts } });

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    fetchLink.mockReset().mockResolvedValue("ready");
  });

  it("is registered", () => {
    expect(taskList[FETCH_LINK_TASK]).toBeTypeOf("function");
  });

  it("fetches the payload's link, scoped to its user", async () => {
    await run({ itemId: "abc", userId: "u" }, helpers(1));
    expect(fetchLink).toHaveBeenCalledWith("abc", "u", {
      db,
      storage,
      finalAttempt: false,
    });
  });

  it("flags the last attempt", async () => {
    await run({ itemId: "abc", userId: "u" }, helpers(5));
    expect(fetchLink).toHaveBeenCalledWith(
      "abc",
      "u",
      expect.objectContaining({ finalAttempt: true }),
    );
  });

  it("drops invalid payloads", async () => {
    await run({ nope: 1 }, helpers(1));
    await run({ itemId: "abc" }, helpers(1));
    await run(null, helpers(1));
    expect(fetchLink).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining("invalid payload"), {
      nope: 1,
    });
  });

  it("lets failures propagate so the queue retries", async () => {
    fetchLink.mockRejectedValue(new Error("timeout"));
    await expect(run({ itemId: "abc", userId: "u" }, helpers(1))).rejects.toThrow("timeout");
  });
});

describe("backup task", () => {
  const backupTask = () => taskList["backup"] as (p: unknown, h: unknown) => Promise<void>;

  beforeEach(() => {
    runBackup.mockReset().mockResolvedValue({ dump: "magpie-x.dump", files: { copied: 2 } });
    trackRun.mockClear();
  });

  it("does nothing while BACKUP_DIR is not set", async () => {
    stubConfigEnv();
    await backupTask()({}, {});
    expect(runBackup).not.toHaveBeenCalled();
  });

  it("runs the backup with the configured directory and retention, tracked as a run", async () => {
    stubConfigEnv({ BACKUP_DIR: "/backups", BACKUP_KEEP_DAYS: "7" });
    await backupTask()({}, {});
    expect(trackRun).toHaveBeenCalledWith(db, "backup", expect.any(Function));
    expect(runBackup).toHaveBeenCalledWith({
      db,
      storage,
      databaseUrl: "postgres://example/db",
      dir: "/backups",
      keepDays: 7,
    });
  });

  it("lets a failed backup fail the job so it is visible and retried", async () => {
    stubConfigEnv({ BACKUP_DIR: "/backups" });
    trackRun.mockImplementationOnce(async (_db, _task, run) => {
      await run();
    });
    runBackup.mockRejectedValue(new Error("Backup incomplete: boom"));
    await expect(backupTask()({}, {})).rejects.toThrow("Backup incomplete");
  });
});
