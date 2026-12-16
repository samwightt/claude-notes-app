import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const generateThumbnail = vi.fn<(...args: unknown[]) => Promise<boolean>>();
const storage = { name: "storage" };
const db = { name: "db" };

vi.mock("../db", () => ({ db }));
vi.mock("../storage", () => ({ getStorage: () => storage }));
const recognizeItemText = vi.fn<(...args: unknown[]) => Promise<boolean>>();
const ocr = { name: "ocr" };
const hashImage = vi.fn<(...args: unknown[]) => Promise<boolean>>();
const sweepMissingThumbnails = vi.fn<(...args: unknown[]) => Promise<unknown>>();
const purgeTrash = vi.fn<(...args: unknown[]) => Promise<number>>();
const purgeInvites = vi.fn<(...args: unknown[]) => Promise<number>>();
const repairThumbnail = vi.fn<(id: string, userId: string) => Promise<boolean>>();

vi.mock("./thumbnail", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./thumbnail")>()),
  generateThumbnail,
}));
vi.mock("./ocr", () => ({ recognizeItemText }));
vi.mock("../ocr", () => ({ getOcr: () => ocr }));
vi.mock("./hash-image", () => ({ hashImage }));
vi.mock("../auth/purge-invites", () => ({ purgeInvites }));
vi.mock("./purge-trash", () => ({ purgeTrash }));
vi.mock("./sweep", () => ({ sweepMissingThumbnails }));
vi.mock("./queue", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./queue")>()),
  repairThumbnail,
}));

const { taskList } = await import("./tasks");
const { OCR_TASK, THUMBNAIL_TASK, SWEEP_TASK, PURGE_INVITES_TASK, PURGE_TRASH_TASK } =
  await import("./queue");
const { UnprocessableImageError } = await import("./thumbnail");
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
    hashImage.mockRejectedValue(new Error("boom"));
    await expect(hashTask({ itemId: "abc", userId: "u" }, {})).rejects.toThrow("boom");
  });
});

describe("sweep task", () => {
  it("sweeps with the real enqueue function", async () => {
    sweepMissingThumbnails.mockResolvedValue({});
    await (taskList[SWEEP_TASK] as (p: unknown, h: unknown) => Promise<void>)({}, {});
    expect(sweepMissingThumbnails).toHaveBeenCalledWith({
      db,
      storage,
      enqueue: repairThumbnail,
    });
  });
});

describe("ocr task", () => {
  const ocrTask = taskList[OCR_TASK] as (payload: unknown, helpers: unknown) => Promise<void>;

  beforeEach(() => {
    recognizeItemText.mockReset().mockResolvedValue(true);
  });

  it("recognizes text for the payload's item with the configured engine", async () => {
    await ocrTask({ itemId: "abc", userId: "u1" }, {});
    expect(recognizeItemText).toHaveBeenCalledWith("abc", "u1", { db, storage, ocr });
  });

  it("drops malformed payloads", async () => {
    await ocrTask({ nope: 1 }, {});
    expect(recognizeItemText).not.toHaveBeenCalled();
  });

  it("lets failures through so the job is retried", async () => {
    recognizeItemText.mockRejectedValue(new Error("service down"));
    await expect(ocrTask({ itemId: "abc", userId: "u1" }, {})).rejects.toThrow("service down");
  });
});

describe("purge invites task", () => {
  it("purges old invites from the database", async () => {
    purgeInvites.mockResolvedValue(2);
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    await (taskList[PURGE_INVITES_TASK] as (p: unknown, h: unknown) => Promise<void>)({}, {});
    expect(purgeInvites).toHaveBeenCalledWith(db);
    expect(log).toHaveBeenCalledWith("Purged 2 old invites");
  });
});

describe("purge trash task", () => {
  it("purges expired trashed images with the shared db and storage", async () => {
    purgeTrash.mockResolvedValue(2);
    vi.spyOn(console, "log").mockImplementation(() => {});
    await (taskList[PURGE_TRASH_TASK] as (p: unknown, h: unknown) => Promise<void>)({}, {});
    expect(purgeTrash).toHaveBeenCalledWith({ db, storage });
  });
});
