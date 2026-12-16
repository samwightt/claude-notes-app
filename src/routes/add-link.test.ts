import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { stubConfigEnv } from "../lib/server/test-env";
import { createTestUser } from "../lib/server/db/test-helpers";
import { library } from "../lib/server/library";

const enqueueFetchLink = vi.fn<(id: string, userId: string) => Promise<void>>();
vi.mock("../lib/server/jobs/queue", () => ({ enqueueFetchLink }));
vi.mock("../lib/server/db", async () => {
  const { createTestDb } = await import("../lib/server/db/test-helpers");
  return { db: await createTestDb() };
});

const { db } = await import("../lib/server/db");
const { actions, load } = await import("./+page.server");

await createTestUser(db as never, "alice");
await createTestUser(db as never, "bob");

const post = (url: string, userId: string | null = "alice") =>
  actions.addLink({
    request: new Request("http://localhost/?/addLink", {
      method: "POST",
      body: new URLSearchParams({ url }),
    }),
    locals: { user: userId ? { id: userId } : null },
  } as never) as Promise<
    { status?: number; data?: { form: { valid: boolean } } } | { form: unknown }
  >;

const linksOf = async (userId: string) =>
  (await library(db as never, userId).items.listBoard({ limit: 100, offset: 0 })).filter(
    (row) => row.kind === "link",
  );

describe("/?/addLink", () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    stubConfigEnv();
    enqueueFetchLink.mockReset().mockResolvedValue();
  });

  it("saves a pending link for the user and enqueues one fetch", async () => {
    await post("example.com/article?utm_source=x");
    const [link] = await linksOf("alice");
    expect(link).toMatchObject({
      kind: "link",
      url: "https://example.com/article?utm_source=x",
      normalizedUrl: "https://example.com/article",
      title: "example.com",
      fetchStatus: "pending",
    });
    expect(enqueueFetchLink).toHaveBeenCalledExactlyOnceWith(link.id, "alice");
  });

  it("answers 413 and saves nothing once the user's library is full", async () => {
    stubConfigEnv({ MAX_ITEMS_PER_USER: "1" });
    await post("https://one.example");
    enqueueFetchLink.mockClear();
    const result = await post("https://two.example");
    expect(result).toMatchObject({ status: 413 });
    expect((await linksOf("alice")).length).toBe(1);
    expect(enqueueFetchLink).not.toHaveBeenCalled();
  });

  it("never stores credentials from the URL", async () => {
    await post("https://user:secret@creds.example/x");
    const links = await linksOf("alice");
    const saved = links.find((l) => l.url?.includes("creds.example"));
    expect(saved?.url).toBe("https://creds.example/x");
    expect(saved?.title).toBe("creds.example");
  });

  it("rejects an invalid URL without creating or enqueuing anything", async () => {
    const before = (await linksOf("alice")).length;
    const result = await post("ftp://example.com");
    expect(result).toMatchObject({ status: 400 });
    expect((await linksOf("alice")).length).toBe(before);
    expect(enqueueFetchLink).not.toHaveBeenCalled();
  });

  it("keeps the link when the job cannot be queued", async () => {
    enqueueFetchLink.mockImplementation(async () => {
      throw new Error("down");
    });
    const before = (await linksOf("bob")).length;
    await post("https://queue-down.example", "bob");
    expect((await linksOf("bob")).length).toBe(before + 1);
  });

  it("requires a signed-in user", async () => {
    await expect(post("example.com", null)).rejects.toMatchObject({ status: 401 });
    expect(enqueueFetchLink).not.toHaveBeenCalled();
  });

  it("puts a pending link on the board as a link item", async () => {
    await post("https://www.pending.example/read");
    const data = (await load({
      locals: { user: { id: "alice" } },
      url: new URL("http://localhost/"),
    } as never)) as { counts: { links: number }; items: Array<Record<string, unknown>> };
    expect(data.counts.links).toBeGreaterThan(0);
    expect(data.items.find((i) => i.url === "https://www.pending.example/read")).toMatchObject({
      kind: "link",
      host: "pending.example",
      status: "pending",
      title: "pending.example",
      hasImage: false,
      hasFavicon: false,
    });
  });

  it("scopes links to their owner on the board", async () => {
    await post("https://alice-only.example/");
    const board = async (userId: string) =>
      (await load({
        locals: { user: { id: userId } },
        url: new URL("http://localhost/"),
      } as never)) as {
        items: Array<{ kind: string; url?: string; status?: string; host?: string }>;
      };
    expect((await board("alice")).items.map((l) => l.url)).toContain("https://alice-only.example/");
    expect((await board("bob")).items.map((l) => l.url)).not.toContain(
      "https://alice-only.example",
    );
  });
});
