import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createTestUser, createWorkerTestDb } from "../../../lib/server/db/test-helpers";
import { items } from "../../../lib/server/db/schema";

const testDb = await createWorkerTestDb();
await createTestUser(testDb, "u1");
await createTestUser(testDb, "u2");
vi.mock("../../../lib/server/db", () => ({ db: testDb }));
const enqueueThumbnail = vi.fn<(...args: unknown[]) => Promise<void>>();
vi.mock("../../../lib/server/jobs/queue", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../lib/server/jobs/queue")>()),
  enqueueThumbnail,
}));

const { stubConfigEnv } = await import("../../../lib/server/test-env");
stubConfigEnv();
const { actions, load } = await import("./+page.server");

const image = async (userId: string) =>
  (
    await testDb
      .insert(items)
      .values({
        userId,
        kind: "image",
        storageKey: crypto.randomUUID(),
        mimeType: "image/png",
        thumbnailError: "bad",
      })
      .returning()
  )[0];

const post = (
  action: "retry" | "retryAll",
  userId: string | null,
  body: Record<string, string> = {},
) =>
  actions[action]({
    locals: { user: userId ? { id: userId } : null },
    request: new Request("http://x/settings/status", {
      method: "POST",
      body: new URLSearchParams(body),
    }),
  } as never) as Promise<unknown>;

describe("job status page server", () => {
  beforeEach(() => enqueueThumbnail.mockReset().mockResolvedValue());

  it("loads counts, sweeps and only the signed-in user's failures", async () => {
    const mine = await image("u1");
    await image("u2");
    const data = (await load({ locals: { user: { id: "u1" } } } as never)) as {
      counts: unknown[];
      runs: { ranAt: string | null }[];
      failures: { itemId: string; at: string | null }[];
    };
    expect(data).toMatchObject({ workerStarted: true });
    expect(data.counts).toHaveLength(4);
    expect(data.runs.every((run) => run.ranAt === null)).toBe(true);
    expect(data.failures.map((f) => f.itemId)).toEqual([mine.id]);
  });

  it("denies the load to a signed-out visitor", async () => {
    await expect(load({ locals: { user: null } } as never)).rejects.toMatchObject({ status: 401 });
  });

  it("retries the owner's item", async () => {
    const mine = await image("u1");
    expect(await post("retry", "u1", { itemId: mine.id, kind: "thumbnail" })).toEqual({
      retried: 1,
    });
    expect(enqueueThumbnail).toHaveBeenCalledWith(mine.id, "u1");
  });

  it("answers 404 for another user's item and does not enqueue", async () => {
    const theirs = await image("u2");
    await expect(
      post("retry", "u1", { itemId: theirs.id, kind: "thumbnail" }),
    ).rejects.toMatchObject({
      status: 404,
    });
    expect(enqueueThumbnail).not.toHaveBeenCalled();
  });

  it("denies retry to a signed-out visitor", async () => {
    const mine = await image("u1");
    await expect(post("retry", null, { itemId: mine.id, kind: "thumbnail" })).rejects.toMatchObject(
      {
        status: 401,
      },
    );
    await expect(post("retryAll", null)).rejects.toMatchObject({ status: 401 });
    expect(enqueueThumbnail).not.toHaveBeenCalled();
  });

  it("rejects a missing item id or unknown kind", async () => {
    expect(await post("retry", "u1", { kind: "thumbnail" })).toMatchObject({ status: 400 });
    expect(await post("retry", "u1", { itemId: "x", kind: "bogus" })).toMatchObject({
      status: 400,
    });
  });

  it("retries all of the user's failures only", async () => {
    const mine = await image("u1");
    const theirs = await image("u2");
    const before = (await load({ locals: { user: { id: "u1" } } } as never)) as {
      failures: unknown[];
    };
    const result = (await post("retryAll", "u1")) as { retried: number };
    expect(result.retried).toBe(before.failures.length);
    expect(result.retried).toBeGreaterThanOrEqual(1);
    expect(enqueueThumbnail).toHaveBeenCalledWith(mine.id, "u1");
    expect(enqueueThumbnail).not.toHaveBeenCalledWith(theirs.id, "u2");
  });

  it("retries no more than RETRY_ALL_LIMIT failures per click", async () => {
    await image("u1");
    await image("u1");
    stubConfigEnv({ RETRY_ALL_LIMIT: "1" });
    const result = (await post("retryAll", "u1")) as { retried: number };
    expect(result.retried).toBe(1);
    stubConfigEnv();
  });
});
