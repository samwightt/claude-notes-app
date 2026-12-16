import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { stubConfigEnv } from "../../../lib/server/test-env";
import { items } from "../../../lib/server/db/schema";
import { createTestDb, createTestUser } from "../../../lib/server/db/test-helpers";
import { library } from "../../../lib/server/library";

const testDb = vi.hoisted(() => ({ current: undefined as unknown }));
const enqueueFetchLink = vi.hoisted(() => vi.fn<(id: string, userId: string) => Promise<void>>());

vi.mock("../../../lib/server/jobs/queue", () => ({ enqueueFetchLink }));
vi.mock("../../../lib/server/db", () => ({
  db: new Proxy(
    {},
    { get: (_, prop) => (testDb.current as Record<string | symbol, unknown>)[prop] },
  ),
}));

const { POST } = await import("./+server");

let db: Awaited<ReturnType<typeof createTestDb>>;

beforeEach(async () => {
  vi.unstubAllEnvs();
  stubConfigEnv();
  db = await createTestDb();
  await createTestUser(db, "alice");
  await createTestUser(db, "bob");
  testDb.current = db;
  enqueueFetchLink.mockReset().mockResolvedValue();
});

const post = (user: unknown, body: unknown) =>
  POST({
    locals: { user },
    request: new Request("http://localhost/api/links", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  } as never) as Promise<Response>;

describe("POST /api/links quota", () => {
  it("refuses a link with 413 once the user reaches the item limit, without queueing a fetch", async () => {
    stubConfigEnv({ MAX_ITEMS_PER_USER: "1" });
    expect((await post({ id: "alice" }, { url: "https://a.example" })).status).toBe(201);
    enqueueFetchLink.mockClear();
    await expect(post({ id: "alice" }, { url: "https://b.example" })).rejects.toMatchObject({
      status: 413,
    });
    expect(enqueueFetchLink).not.toHaveBeenCalled();
    expect((await post({ id: "bob" }, { url: "https://c.example" })).status).toBe(201);
  });
});

describe("POST /api/links", () => {
  it("creates a link owned by the signed-in user and queues the fetch", async () => {
    const response = await post({ id: "alice" }, { url: "example.com/a" });
    expect(response.status).toBe(201);
    const { id, queued } = (await response.json()) as { id: string; queued: boolean };
    expect(queued).toBe(true);
    expect(await library(db, "alice").items.find(id)).toMatchObject({
      kind: "link",
      url: "https://example.com/a",
    });
    expect(await library(db, "bob").items.find(id)).toBeNull();
    expect(enqueueFetchLink).toHaveBeenCalledExactlyOnceWith(id, "alice");
  });

  it("still saves and reports queued false when the queue is down", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    enqueueFetchLink.mockRejectedValue(new Error("down"));
    const response = await post({ id: "alice" }, { url: "https://a.example" });
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ queued: false });
    expect(await db.select().from(items)).toHaveLength(1);
  });

  it("rejects invalid or missing URLs without saving", async () => {
    await expect(post({ id: "alice" }, { url: "ftp://x.example" })).rejects.toMatchObject({
      status: 400,
    });
    await expect(post({ id: "alice" }, {})).rejects.toMatchObject({ status: 400 });
    await expect(post({ id: "alice" }, "not json")).rejects.toMatchObject({ status: 400 });
    expect(await db.select().from(items)).toHaveLength(0);
    expect(enqueueFetchLink).not.toHaveBeenCalled();
  });

  it("requires a signed-in user", async () => {
    await expect(post(null, { url: "https://a.example" })).rejects.toMatchObject({ status: 401 });
    expect(await db.select().from(items)).toHaveLength(0);
    expect(enqueueFetchLink).not.toHaveBeenCalled();
  });
});
