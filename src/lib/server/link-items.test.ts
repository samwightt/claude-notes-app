import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { stubConfigEnv } from "./test-env";
import { createTestDb, createTestUser } from "./db/test-helpers";
import { library } from "./library";

const enqueueFetchLink = vi.fn<(id: string, userId: string) => Promise<void>>();
vi.mock("./jobs/queue", () => ({ enqueueFetchLink }));

const { createLink } = await import("./link-items");

describe("createLink", () => {
  let db: Awaited<ReturnType<typeof createTestDb>>;
  beforeEach(async () => {
    vi.unstubAllEnvs();
    stubConfigEnv();
    db = await createTestDb();
    await createTestUser(db, "alice");
    await createTestUser(db, "bob");
    enqueueFetchLink.mockReset().mockResolvedValue();
  });

  it("saves the link and enqueues one fetch", async () => {
    const { id, queued } = await createLink(db, "alice", "https://a.example/x?utm_source=y");
    expect(queued).toBe(true);
    expect(await library(db, "alice").items.find(id)).toMatchObject({
      kind: "link",
      normalizedUrl: "https://a.example/x",
      fetchStatus: "pending",
    });
    expect(enqueueFetchLink).toHaveBeenCalledExactlyOnceWith(id, "alice");
  });

  it("strips credentials and uses the displayed host as the fallback title", async () => {
    const { id } = await createLink(db, "alice", "https://u:pw@www.a.example/x");
    expect(await library(db, "alice").items.find(id)).toMatchObject({
      url: "https://www.a.example/x",
      title: "a.example",
    });
  });

  it("keeps the link and reports queued false when the queue throws", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    enqueueFetchLink.mockRejectedValue(new Error("down"));
    const { id, queued } = await createLink(db, "alice", "https://b.example");
    expect(queued).toBe(false);
    expect(await library(db, "alice").items.find(id)).not.toBeNull();
  });

  it("does not expose the link to another user", async () => {
    const { id } = await createLink(db, "alice", "https://c.example");
    expect(await library(db, "bob").items.find(id)).toBeNull();
  });
});
