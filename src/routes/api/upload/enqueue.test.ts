import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const enqueueOcr = vi.fn<(id: string, userId: string) => Promise<boolean>>();
const enqueueThumbnail = vi.fn<(id: string, userId: string) => Promise<void>>();
const enqueueHash = vi.fn<(id: string, userId: string) => Promise<void>>();
const saveImageUpload =
  vi.fn<(...args: unknown[]) => Promise<{ id: string; exactDuplicates: string[] }>>();

import { stubConfigEnv } from "../../../lib/server/test-env";

vi.mock("../../../lib/server/db", () => ({ db: {} }));
vi.mock("../../../lib/server/storage", () => ({ getStorage: () => ({}) }));
vi.mock("../../../lib/server/jobs/queue", () => ({ enqueueThumbnail, enqueueHash, enqueueOcr }));
vi.mock("../../../lib/server/uploads", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../lib/server/uploads")>()),
  saveImageUpload,
}));

const { POST } = await import("./+server");

async function upload() {
  const form = new FormData();
  form.set("file", new File(["x"], "a.png"));
  const encoded = new Response(form);
  const body = new Uint8Array(await encoded.arrayBuffer());
  const request = new Request("http://localhost/api/upload", {
    method: "POST",
    body,
    headers: {
      "content-type": encoded.headers.get("content-type") ?? "",
      "content-length": String(body.byteLength),
    },
  });
  return POST({ request, locals: { user: { id: "u" } } } as never);
}

describe("POST /api/upload thumbnail job", () => {
  beforeEach(() => {
    stubConfigEnv();
    enqueueThumbnail.mockReset().mockResolvedValue();
    enqueueHash.mockReset().mockResolvedValue();
    enqueueOcr.mockReset().mockResolvedValue(true);
    saveImageUpload.mockReset().mockResolvedValue({ id: "item-1", exactDuplicates: ["old"] });
  });

  it("enqueues a thumbnail for the new item", async () => {
    const response = await upload();
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ id: "item-1", exactDuplicates: ["old"] });
    expect(enqueueThumbnail).toHaveBeenCalledWith("item-1", "u");
    expect(enqueueHash).toHaveBeenCalledWith("item-1", "u");
  });

  it("saves the upload for the signed-in user", async () => {
    await upload();
    expect(saveImageUpload).toHaveBeenCalledWith(expect.objectContaining({ userId: "u" }));
  });

  it("still succeeds when the queue is unavailable", async () => {
    enqueueThumbnail.mockRejectedValue(new Error("down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await upload();
    expect(response.status).toBe(201);
  });

  it("still succeeds when hashing cannot be queued", async () => {
    enqueueHash.mockRejectedValue(new Error("down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await upload();
    expect(response.status).toBe(201);
  });

  it("enqueues OCR for the new item", async () => {
    await upload();
    expect(enqueueOcr).toHaveBeenCalledWith("item-1", "u");
  });

  it("still succeeds when the OCR job cannot be queued", async () => {
    enqueueOcr.mockRejectedValue(new Error("down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await upload();
    expect(response.status).toBe(201);
  });
});
