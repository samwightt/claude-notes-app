import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const generateThumbnail = vi.fn<(...args: unknown[]) => Promise<boolean>>();
const storage = { name: "storage" };
const db = { name: "db" };

vi.mock("../db", () => ({ db }));
vi.mock("../storage", () => ({ getStorage: () => storage }));
vi.mock("./thumbnail", () => ({ generateThumbnail }));
const recognizeItemText = vi.fn<(...args: unknown[]) => Promise<boolean>>();
const ocr = { name: "ocr" };
vi.mock("./ocr", () => ({ recognizeItemText }));
vi.mock("../ocr", () => ({ getOcr: () => ocr }));
const hashImage = vi.fn<(...args: unknown[]) => Promise<boolean>>();
vi.mock("./hash-image", () => ({ hashImage }));

const { taskList } = await import("./tasks");
const { OCR_TASK, THUMBNAIL_TASK } = await import("./queue");
const task = taskList[THUMBNAIL_TASK] as (payload: unknown, helpers: unknown) => Promise<void>;

describe("thumbnail task", () => {
  beforeEach(() => {
    generateThumbnail.mockReset().mockResolvedValue(true);
  });

  it("generates the thumbnail for the payload's item", async () => {
    await task({ itemId: "abc" }, {});
    expect(generateThumbnail).toHaveBeenCalledWith("abc", { db, storage });
  });

  it("drops malformed payloads instead of retrying them", async () => {
    await task({ nope: 1 }, {});
    await task(null, {});
    expect(generateThumbnail).not.toHaveBeenCalled();
  });

  it("lets failures through so the job is retried", async () => {
    generateThumbnail.mockImplementation(async () => {
      throw new Error("boom");
    });
    await expect(task({ itemId: "abc" }, {})).rejects.toThrow("boom");
  });
});

describe("ocr task", () => {
  const ocrTask = taskList[OCR_TASK] as (payload: unknown, helpers: unknown) => Promise<void>;

  beforeEach(() => {
    recognizeItemText.mockReset().mockResolvedValue(true);
  });

  it("recognizes text for the payload's item with the configured engine", async () => {
    await ocrTask({ itemId: "abc" }, {});
    expect(recognizeItemText).toHaveBeenCalledWith("abc", { db, storage, ocr });
  });

  it("drops malformed payloads", async () => {
    await ocrTask({ nope: 1 }, {});
    expect(recognizeItemText).not.toHaveBeenCalled();
  });

  it("lets failures through so the job is retried", async () => {
    recognizeItemText.mockRejectedValue(new Error("service down"));
    await expect(ocrTask({ itemId: "abc" }, {})).rejects.toThrow("service down");
  });
});

describe("hash task", () => {
  const hashTask = taskList["hash-image"] as (payload: unknown, helpers: unknown) => Promise<void>;

  beforeEach(() => {
    hashImage.mockReset().mockResolvedValue(true);
  });

  it("hashes the payload's item", async () => {
    await hashTask({ itemId: "abc" }, {});
    expect(hashImage).toHaveBeenCalledWith("abc", { db, storage });
  });

  it("drops malformed payloads and lets failures retry", async () => {
    await hashTask({ nope: 1 }, {});
    expect(hashImage).not.toHaveBeenCalled();
    hashImage.mockRejectedValue(new Error("boom"));
    await expect(hashTask({ itemId: "abc" }, {})).rejects.toThrow("boom");
  });
});
