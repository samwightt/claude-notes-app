import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const enqueueThumbnail = vi.fn<(id: string, userId: string) => Promise<void>>();
const enqueueHash = vi.fn<(id: string, userId: string) => Promise<void>>();
const enqueueOcr = vi.fn<(id: string, userId: string) => Promise<boolean>>();

vi.mock("./queue", () => ({ enqueueThumbnail, enqueueHash, enqueueOcr }));

const { enqueueImageJobs } = await import("./enqueue-image");

describe("enqueueImageJobs", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    enqueueThumbnail.mockReset().mockResolvedValue();
    enqueueHash.mockReset().mockResolvedValue();
    enqueueOcr.mockReset().mockResolvedValue(true);
  });

  it("enqueues the thumbnail, OCR and hash jobs for the owner", async () => {
    await enqueueImageJobs("item-1", "u");
    expect(enqueueThumbnail).toHaveBeenCalledWith("item-1", "u");
    expect(enqueueOcr).toHaveBeenCalledWith("item-1", "u");
    expect(enqueueHash).toHaveBeenCalledWith("item-1", "u");
  });

  it("logs a failing job and still enqueues the rest", async () => {
    enqueueThumbnail.mockRejectedValue(new Error("down"));
    await enqueueImageJobs("item-1", "u");
    expect(console.error).toHaveBeenCalledWith(
      "Could not enqueue thumbnail for item-1",
      expect.any(Error),
    );
    expect(enqueueOcr).toHaveBeenCalled();
    expect(enqueueHash).toHaveBeenCalled();
  });

  it("labels OCR and hashing failures separately", async () => {
    enqueueOcr.mockRejectedValue(new Error("down"));
    enqueueHash.mockRejectedValue(new Error("down"));
    await enqueueImageJobs("item-1", "u");
    expect(console.error).toHaveBeenCalledWith(
      "Could not enqueue OCR for item-1",
      expect.any(Error),
    );
    expect(console.error).toHaveBeenCalledWith(
      "Could not enqueue hashing for item-1",
      expect.any(Error),
    );
  });
});
