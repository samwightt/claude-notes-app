import { describe, expect, it, vi } from "vite-plus/test";
import { createMemoryStorage } from "../../../lib/server/storage/memory";
import { setStorage } from "../../../lib/server/storage";

vi.mock("../../../lib/server/db", () => ({ db: {} }));
vi.mock("../../../lib/server/jobs/queue", () => ({
  enqueueThumbnail: vi.fn<(id: string) => Promise<void>>(),
}));

const { POST } = await import("./+server");

function request(body: FormData | null = new FormData()) {
  return new Request("http://localhost/api/upload", { method: "POST", body });
}

const call = (user: unknown, req: Request) => POST({ request: req, locals: { user } } as never);

describe("POST /api/upload", () => {
  it("rejects unauthenticated requests", async () => {
    setStorage(createMemoryStorage());
    await expect(call(null, request())).rejects.toMatchObject({ status: 401 });
  });

  it("rejects a request without a file", async () => {
    await expect(call({ id: "u" }, request())).rejects.toMatchObject({ status: 400 });
  });

  it("returns a clear error for non-images", async () => {
    const form = new FormData();
    form.set("file", new File(["hello"], "a.txt", { type: "text/plain" }));
    await expect(call({ id: "u" }, request(form))).rejects.toMatchObject({ status: 415 });
  });
});
