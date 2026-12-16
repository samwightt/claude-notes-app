import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { resetConfig } from "../../../lib/server/config";
import { items } from "../../../lib/server/db/schema";
import { createTestDb, createTestUser } from "../../../lib/server/db/test-helpers";
import { enqueueHash, enqueueThumbnail } from "../../../lib/server/jobs/queue";
import { createMemoryStorage } from "../../../lib/server/storage/test-helpers";
import { stubConfigEnv } from "../../../lib/server/test-env";

const testDb = vi.hoisted(() => ({ current: undefined as unknown }));
const testStorage = vi.hoisted(() => ({ current: undefined as unknown }));

vi.mock("../../../lib/server/storage", () => ({ getStorage: () => testStorage.current }));

vi.mock("../../../lib/server/db", () => ({
  db: new Proxy(
    {},
    { get: (_, prop) => (testDb.current as Record<string | symbol, unknown>)[prop] },
  ),
}));
vi.mock("../../../lib/server/jobs/queue", () => ({
  enqueueThumbnail: vi.fn<(id: string) => Promise<void>>(),
  enqueueHash: vi.fn<(id: string) => Promise<void>>(),
  enqueueOcr: vi.fn<(id: string, userId: string) => Promise<void>>(async () => {}),
}));

const { POST } = await import("./+server");

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0];
const png = () => new File([new Uint8Array(PNG)], "meme.png", { type: "image/png" });

async function request(form: FormData, headers: Record<string, string | null> = {}) {
  const encoded = new Response(form);
  const body = new Uint8Array(await encoded.arrayBuffer());
  const finalHeaders = new Headers({
    "content-type": encoded.headers.get("content-type") ?? "",
    "content-length": String(body.byteLength),
  });
  for (const [name, value] of Object.entries(headers)) {
    if (value === null) finalHeaders.delete(name);
    else finalHeaders.set(name, value);
  }
  return new Request("http://localhost/api/upload", {
    method: "POST",
    body,
    headers: finalHeaders,
  });
}

const call = (user: unknown, req: Request) => POST({ request: req, locals: { user } } as never);
const user = { id: "u" };

function formWith(file: File, lastModified?: string) {
  const form = new FormData();
  form.set("file", file);
  if (lastModified !== undefined) form.set("lastModified", lastModified);
  return form;
}

describe("POST /api/upload", () => {
  let storage: ReturnType<typeof createMemoryStorage>;
  let db: Awaited<ReturnType<typeof createTestDb>>;

  beforeEach(async () => {
    stubConfigEnv();
    vi.mocked(enqueueThumbnail).mockReset();
    vi.mocked(enqueueThumbnail).mockResolvedValue(undefined);
    vi.mocked(enqueueHash).mockReset();
    vi.mocked(enqueueHash).mockResolvedValue(undefined);
    storage = createMemoryStorage();
    testStorage.current = storage;
    db = await createTestDb();
    testDb.current = db;
    await createTestUser(db, "u");
  });

  it("rejects unauthenticated requests", async () => {
    await expect(call(null, await request(formWith(png())))).rejects.toMatchObject({
      status: 401,
    });
  });

  it("rejects a request without a file", async () => {
    await expect(call(user, await request(new FormData()))).rejects.toMatchObject({
      status: 400,
    });
  });

  it("returns a clear error for non-images", async () => {
    const form = formWith(new File(["hello"], "a.txt", { type: "text/plain" }));
    await expect(call(user, await request(form))).rejects.toMatchObject({ status: 415 });
  });

  it("stores the image, creates the item and queues a thumbnail on success", async () => {
    const response = await call(user, await request(formWith(png(), "1704153600000")));
    expect(response.status).toBe(201);
    const { id } = (await response.json()) as { id: string };

    const rows = await db.select().from(items);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id,
      userId: "u",
      mimeType: "image/png",
      originalName: "meme.png",
    });
    expect(rows[0].fileLastModified?.toISOString()).toBe("2024-01-02T00:00:00.000Z");
    expect(storage.keys()).toEqual([rows[0].storageKey]);
    expect(enqueueThumbnail).toHaveBeenCalledWith(id, "u");
    expect(enqueueHash).toHaveBeenCalledWith(id, "u");
  });

  it.each([
    ["missing", undefined],
    ["empty", ""],
    ["blank", "   "],
    ["non-numeric", "yesterday"],
    ["zero", "0"],
  ])("ignores a %s lastModified", async (_name, value) => {
    const response = await call(user, await request(formWith(png(), value)));
    expect(response.status).toBe(201);
    const [row] = await db.select().from(items);
    expect(row.fileLastModified).toBeNull();
  });

  it("rejects a declared length over the limit before reading the body", async () => {
    stubConfigEnv({ UPLOAD_MAX_BYTES: "100" });
    try {
      const req = await request(formWith(png()), {
        "content-length": String(100 + 64 * 1024 + 1),
      });
      const formData = vi.spyOn(req, "formData");
      await expect(call(user, req)).rejects.toMatchObject({ status: 413 });
      expect(formData).not.toHaveBeenCalled();
      expect(await db.select().from(items)).toHaveLength(0);
    } finally {
      vi.unstubAllEnvs();
      resetConfig();
    }
  });

  it("accepts a declared length exactly at the limit plus overhead", async () => {
    stubConfigEnv({ UPLOAD_MAX_BYTES: "100" });
    try {
      const req = await request(formWith(png()), { "content-length": String(100 + 64 * 1024) });
      const response = await call(user, req);
      expect(response.status).toBe(201);
    } finally {
      vi.unstubAllEnvs();
      resetConfig();
    }
  });

  it("rejects the file itself when it exceeds the limit", async () => {
    stubConfigEnv({ UPLOAD_MAX_BYTES: "4" });
    try {
      await expect(call(user, await request(formWith(png())))).rejects.toMatchObject({
        status: 413,
      });
      expect(storage.keys()).toHaveLength(0);
    } finally {
      vi.unstubAllEnvs();
      resetConfig();
    }
  });

  it.each([
    ["missing", null],
    ["empty", ""],
    ["non-numeric", "lots"],
    ["negative", "-5"],
    ["fractional", "1.5"],
  ])("rejects a %s Content-Length with 411 without reading the body", async (_name, value) => {
    const req = await request(formWith(png()), { "content-length": value });
    const formData = vi.spyOn(req, "formData");
    await expect(call(user, req)).rejects.toMatchObject({ status: 411 });
    expect(formData).not.toHaveBeenCalled();
    expect(await db.select().from(items)).toHaveLength(0);
  });
});
