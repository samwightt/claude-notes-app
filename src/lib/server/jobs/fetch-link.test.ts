import http from "node:http";
import type { AddressInfo } from "node:net";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { eq } from "drizzle-orm";
import { items } from "../db/schema";
import { createTestDb, createTestUser } from "../db/test-helpers";
import { createFetcher } from "../safe-fetch/safe-fetch";
import { createMemoryStorage } from "../storage/test-helpers";
import { fetchLink, LINK_FAVICON_SIZE, LINK_IMAGE_SIZE, requestRefetch } from "./fetch-link";
import { linkFaviconKey, linkImageKey } from "../storage/keys";

let server: http.Server;
let port: number;
let pngBytes: Buffer;

const PAGE = (head: string) => `<html><head>${head}</head><body>hi</body></html>`;

beforeAll(async () => {
  pngBytes = await sharp({
    create: { width: 2000, height: 1000, channels: 3, background: { r: 10, g: 120, b: 200 } },
  })
    .png()
    .toBuffer();
  server = http.createServer((req, res) => {
    const path = req.url ?? "/";
    const html = (status: number, body = "") => {
      res.writeHead(status, { "content-type": "text/html" });
      res.end(body);
    };
    if (path === "/full")
      return html(
        200,
        PAGE(
          '<title>Plain</title><meta property="og:title" content="OG Title"><meta property="og:description" content="About it"><meta property="og:site_name" content="Example"><meta property="og:image" content="/photo.png"><link rel="icon" href="/icon.png">',
        ),
      );
    if (path === "/bare") return html(200, PAGE(""));
    if (path === "/badimages")
      return html(
        200,
        PAGE(
          '<title>T</title><meta property="og:image" content="/missing.png"><link rel="icon" href="/garbage.png">',
        ),
      );
    if (path === "/photo.png" || path === "/icon.png") {
      res.writeHead(200, { "content-type": "image/png" });
      return res.end(pngBytes);
    }
    if (path === "/garbage.png") {
      res.writeHead(200, { "content-type": "image/png" });
      return res.end("not an image");
    }
    if (path === "/boom") return html(503);
    if (path === "/gone") return html(404);
    if (path === "/json") {
      res.writeHead(200, { "content-type": "application/json" });
      return res.end("{}");
    }
    html(404);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  port = (server.address() as AddressInfo).port;
});

afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

const testFetch = () =>
  createFetcher({
    resolve: async () => [{ address: "127.0.0.1", family: 4 }],
    isBlockedAddress: () => false,
    allowedPorts: new Set([port]),
  });

async function setup(path: string, values: Partial<typeof items.$inferInsert> = {}) {
  const db = await createTestDb();
  const userId = await createTestUser(db, "u1");
  const storage = createMemoryStorage();
  const url = `http://example.test:${port}${path}`;
  const [item] = await db
    .insert(items)
    .values({ userId, kind: "link", url, normalizedUrl: url, fetchStatus: "pending", ...values })
    .returning();
  const reload = async () =>
    (await db.select().from(items).where(eq(items.id, item.id)).limit(1))[0];
  return { db, userId, storage, item, reload };
}

describe("fetchLink", () => {
  it("stores metadata, a resized preview image and favicon", async () => {
    const { db, userId, storage, item, reload } = await setup("/full");
    const outcome = await fetchLink(item.id, userId, { db, storage, fetch: testFetch() });
    expect(outcome).toBe("ready");

    const row = await reload();
    expect(row).toMatchObject({
      title: "OG Title",
      body: "About it",
      siteName: "Example",
      fetchStatus: "ready",
      fetchError: null,
      imageKey: linkImageKey(item.id),
      faviconKey: linkFaviconKey(item.id),
    });
    expect(row.fetchedAt).toBeInstanceOf(Date);

    const dims = async (key: string) => {
      const stored = await storage.get(key);
      expect(stored?.contentType).toBe("image/webp");
      const meta = await sharp(
        new Uint8Array(await new Response(stored!.body).arrayBuffer()),
      ).metadata();
      return [meta.format, meta.width, meta.height];
    };
    expect(await dims(linkImageKey(item.id))).toEqual(["webp", LINK_IMAGE_SIZE, 640]);
    expect(await dims(linkFaviconKey(item.id))).toEqual(["webp", LINK_FAVICON_SIZE, 32]);
  });

  it("falls back to the hostname for a page with no metadata", async () => {
    const { db, userId, storage, item, reload } = await setup("/bare");
    expect(await fetchLink(item.id, userId, { db, storage, fetch: testFetch() })).toBe("ready");
    const row = await reload();
    expect(row).toMatchObject({
      title: "example.test",
      body: null,
      siteName: "example.test",
      fetchStatus: "ready",
      imageKey: null,
    });
  });

  it("keeps a title and description the user already set", async () => {
    const { db, userId, storage, item, reload } = await setup("/full", {
      title: "My title",
      body: "My notes",
    });
    await fetchLink(item.id, userId, { db, storage, fetch: testFetch() });
    expect(await reload()).toMatchObject({
      title: "My title",
      body: "My notes",
      siteName: "Example",
    });
  });

  it("still finishes ready when the image and favicon fail", async () => {
    const { db, userId, storage, item, reload } = await setup("/badimages");
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await fetchLink(item.id, userId, { db, storage, fetch: testFetch() })).toBe("ready");
    expect(await reload()).toMatchObject({
      title: "T",
      fetchStatus: "ready",
      imageKey: null,
      faviconKey: null,
    });
    expect(storage.keys()).toEqual([]);
  });

  it("marks a permanent failure failed without retrying", async () => {
    const { db, userId, storage, item, reload } = await setup("/gone");
    expect(
      await fetchLink(item.id, userId, { db, storage, fetch: testFetch(), finalAttempt: false }),
    ).toBe("failed");
    expect(await reload()).toMatchObject({ fetchStatus: "failed", fetchError: "HTTP 404" });
  });

  it("marks a bad content type failed", async () => {
    const { db, userId, storage, item, reload } = await setup("/json");
    expect(await fetchLink(item.id, userId, { db, storage, fetch: testFetch() })).toBe("failed");
    expect((await reload()).fetchError).toMatch(/content type/i);
  });

  it("marks a blocked address failed", async () => {
    const { db, userId, storage, item, reload } = await setup("/full");
    const blocking = createFetcher({
      resolve: async () => [{ address: "10.0.0.1", family: 4 }],
      isBlockedAddress: () => true,
      allowedPorts: new Set([port]),
    });
    expect(await fetchLink(item.id, userId, { db, storage, fetch: blocking })).toBe("failed");
    expect((await reload()).fetchStatus).toBe("failed");
  });

  it("rethrows a transient failure while attempts remain and leaves the item pending", async () => {
    const { db, userId, storage, item, reload } = await setup("/boom");
    await expect(
      fetchLink(item.id, userId, { db, storage, fetch: testFetch(), finalAttempt: false }),
    ).rejects.toMatchObject({ retryable: true });
    expect((await reload()).fetchStatus).toBe("pending");
  });

  it("marks a transient failure failed on the final attempt", async () => {
    const { db, userId, storage, item, reload } = await setup("/boom");
    expect(
      await fetchLink(item.id, userId, { db, storage, fetch: testFetch(), finalAttempt: true }),
    ).toBe("failed");
    expect(await reload()).toMatchObject({ fetchStatus: "failed", fetchError: "HTTP 503" });
  });

  it("skips an unknown, non-link or other user's item", async () => {
    const { db, userId, storage, item } = await setup("/full");
    const other = await createTestUser(db, "u2");
    const fetch = vi.fn<NonNullable<Parameters<typeof fetchLink>[2]["fetch"]>>();
    const [image] = await db
      .insert(items)
      .values({ userId, kind: "image", storageKey: "a", mimeType: "image/png" })
      .returning();
    for (const [id, owner] of [
      [crypto.randomUUID(), userId],
      [image.id, userId],
      [item.id, other],
    ]) {
      expect(await fetchLink(id, owner, { db, storage, fetch })).toBe("skipped");
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it("does not overwrite a title edited while the fetch was running", async () => {
    const { db, userId, storage, item, reload } = await setup("/full");
    const real = testFetch();
    const fetch: typeof real = async (url, options) => {
      const result = await real(url, options);
      await db.update(items).set({ title: "Edited meanwhile" }).where(eq(items.id, item.id));
      return result;
    };
    await fetchLink(item.id, userId, { db, storage, fetch });
    expect((await reload()).title).toBe("Edited meanwhile");
  });

  it("removes stored files and skips when the item is deleted mid-fetch", async () => {
    const { db, userId, storage, item } = await setup("/full");
    const real = testFetch();
    const fetch: typeof real = async (url, options) => {
      const result = await real(url, options);
      if (options?.kind === "page") await db.delete(items).where(eq(items.id, item.id));
      return result;
    };
    expect(await fetchLink(item.id, userId, { db, storage, fetch })).toBe("skipped");
    expect(storage.keys()).toEqual([]);
  });

  it("keeps the favicon when only the preview image fails", async () => {
    const { db, userId, storage, item, reload } = await setup("/full");
    vi.spyOn(console, "error").mockImplementation(() => {});
    const real = testFetch();
    const fetch: typeof real = (url, options) =>
      url.endsWith("/photo.png") ? Promise.reject(new Error("nope")) : real(url, options);
    await fetchLink(item.id, userId, { db, storage, fetch });
    expect(await reload()).toMatchObject({
      imageKey: null,
      faviconKey: linkFaviconKey(item.id),
      fetchStatus: "ready",
    });
  });

  it("rethrows unexpected errors while attempts remain and fails on the last", async () => {
    const { db, userId, storage, item, reload } = await setup("/full");
    const fetch = vi.fn<NonNullable<Parameters<typeof fetchLink>[2]["fetch"]>>();
    fetch.mockRejectedValue(new Error("boom"));
    await expect(
      fetchLink(item.id, userId, { db, storage, fetch, finalAttempt: false }),
    ).rejects.toThrow("boom");
    expect(await fetchLink(item.id, userId, { db, storage, fetch, finalAttempt: true })).toBe(
      "failed",
    );
    expect(await reload()).toMatchObject({
      fetchStatus: "failed",
      fetchError: "Unexpected error. See the server log.",
    });
  });

  it("is idempotent", async () => {
    const { db, userId, storage, item, reload } = await setup("/full");
    await fetchLink(item.id, userId, { db, storage, fetch: testFetch() });
    const first = await reload();
    await fetchLink(item.id, userId, { db, storage, fetch: testFetch() });
    const second = await reload();
    expect({ ...second, fetchedAt: null }).toEqual({ ...first, fetchedAt: null });
    expect(storage.keys().sort()).toEqual([linkFaviconKey(item.id), linkImageKey(item.id)].sort());
  });
});

describe("requestRefetch", () => {
  it("marks the link pending and enqueues it", async () => {
    const { db, userId, item, reload } = await setup("/full", {
      fetchStatus: "failed",
      fetchError: "HTTP 404",
    });
    const enqueue = vi.fn<(id: string, owner: string) => Promise<void>>();
    expect(await requestRefetch(item.id, userId, { db, enqueue })).toBe(true);
    expect(enqueue).toHaveBeenCalledWith(item.id, userId);
    expect(await reload()).toMatchObject({ fetchStatus: "pending", fetchError: null });
  });

  it("refuses another user's link and non-links", async () => {
    const { db, item } = await setup("/full");
    const other = await createTestUser(db, "u2");
    const enqueue = vi.fn<(id: string, owner: string) => Promise<void>>();
    expect(await requestRefetch(item.id, other, { db, enqueue })).toBe(false);
    expect(enqueue).not.toHaveBeenCalled();
  });

  it("refuses a trashed link", async () => {
    const { db, userId, item } = await setup("/full");
    await db.update(items).set({ deletedAt: new Date() }).where(eq(items.id, item.id));
    const enqueue = vi.fn<(id: string, owner: string) => Promise<void>>();
    expect(await requestRefetch(item.id, userId, { db, enqueue })).toBe(false);
    expect(enqueue).not.toHaveBeenCalled();
  });
});
