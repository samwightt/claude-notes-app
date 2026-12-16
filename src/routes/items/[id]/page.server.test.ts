import { beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { createTestUser, imageFile } from "../../../lib/server/db/test-helpers";
import { eq } from "drizzle-orm";
import { items } from "../../../lib/server/db/schema";
import { library } from "../../../lib/server/library";

vi.mock("../../../lib/server/db", async () => {
  const { createTestDb } = await import("../../../lib/server/db/test-helpers");
  return { db: await createTestDb() };
});

const { db } = await import("../../../lib/server/db");
const { stubConfigEnv } = await import("../../../lib/server/test-env");
stubConfigEnv();
const { load, actions } = await import("./+page.server");

const run = (userId: string, id: string) =>
  load({ locals: { user: { id: userId } }, params: { id } } as never) as Promise<{
    item: { id: string; originalName: string | null; groupId: string | null };
    newerId: string | null;
    olderId: string | null;
    strip: string[];
    boardPage: number;
    position: { current: number; total: number };
  }>;

const ids: string[] = [];
let bobImage = "";
let note = "";

describe("/items/[id] load", () => {
  beforeAll(async () => {
    await createTestUser(db as never, "alice");
    await createTestUser(db as never, "bob");
    const rows = await db
      .insert(items)
      .values(
        Array.from({ length: 61 }, (_, i) => ({
          userId: "alice",
          kind: "image" as const,
          ...imageFile(),
          originalName: `a${i}.png`,
          createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, i)),
        })),
      )
      .returning({ id: items.id, name: items.originalName });
    ids.push(
      ...rows
        .sort((a, b) => Number(a.name!.slice(1, -4)) - Number(b.name!.slice(1, -4)))
        .map((r) => r.id),
    );
    [{ id: note }] = await db
      .insert(items)
      .values({
        userId: "alice",
        kind: "note",
        body: "hi there\nsecond line",
        createdAt: new Date(Date.UTC(2025, 0, 1)),
      })
      .returning({ id: items.id });
    [{ id: bobImage }] = await db
      .insert(items)
      .values({ userId: "bob", kind: "image", ...imageFile() })
      .returning({ id: items.id });
  });

  it("returns the image title and description", async () => {
    await db
      .update(items)
      .set({ title: "Sunset", body: "Over the bay" })
      .where(eq(items.id, ids[5]));
    expect((await run("alice", ids[5])).item).toMatchObject({
      title: "Sunset",
      description: "Over the bay",
    });
  });

  it("links to the newer and older images in board order", async () => {
    const middle = await run("alice", ids[30]);
    expect(middle.newerId).toBe(ids[31]);
    expect(middle.olderId).toBe(ids[29]);
  });

  it("has no newer neighbour at the top and no older one at the bottom", async () => {
    expect((await run("alice", ids[60])).newerId).toBeNull();
    expect((await run("alice", ids[0])).olderId).toBe(note);
  });

  it("returns a strip of nearby images with the current one in place", async () => {
    const { strip } = await run("alice", ids[30]);
    expect(strip).toEqual(ids.slice(25, 36).reverse());
  });

  it("reports the board page the image appears on", async () => {
    expect((await run("alice", ids[60])).boardPage).toBe(1);
    expect((await run("alice", ids[1])).boardPage).toBe(1);
    expect((await run("alice", ids[0])).boardPage).toBe(2);
  });

  it("reports the position among the user's board items, not other users'", async () => {
    expect((await run("alice", ids[60])).position).toEqual({ current: 1, total: 62 });
    expect((await run("alice", ids[0])).position).toEqual({ current: 61, total: 62 });
    expect((await run("bob", bobImage)).position).toEqual({ current: 1, total: 1 });
  });

  it("loads a note with its whole text", async () => {
    const result = (await load({
      locals: { user: { id: "alice" } },
      params: { id: note },
    } as never)) as {
      kind: string;
      note: { name: string; body: string };
      newerId: string | null;
      olderId: string | null;
      boardPage: number;
    };
    expect(result).toMatchObject({
      kind: "note",
      note: { name: "hi there", body: "hi there\nsecond line" },
      newerId: ids[0],
      olderId: null,
      boardPage: 2,
    });
  });

  it("loads an image's history, oldest first, and only for its owner", async () => {
    const events = library(db as never, "alice").events;
    await events.record(
      ids[5],
      { kind: "uploaded", source: "user" },
      new Date(Date.UTC(2026, 0, 1)),
    );
    await events.record(
      ids[5],
      { kind: "thumbnail_failed", source: "generate-thumbnail", message: "bad" },
      new Date(Date.UTC(2026, 0, 2)),
    );
    const result = (await run("alice", ids[5])) as unknown as {
      events: { kind: string; message: string | null }[];
    };
    expect(result.events.map((e) => [e.kind, e.message])).toEqual([
      ["uploaded", null],
      ["thumbnail_failed", "bad"],
    ]);
    await expect(run("bob", ids[5])).rejects.toMatchObject({ status: 404 });
  });

  it("404s for another user's note", async () => {
    await expect(run("bob", note)).rejects.toMatchObject({ status: 404 });
  });

  it("404s for missing ids and other users' images", async () => {
    await expect(run("alice", "nope")).rejects.toMatchObject({ status: 404 });
    await expect(run("alice", bobImage)).rejects.toMatchObject({ status: 404 });
  });

  it("rejects signed-out requests", async () => {
    await expect(
      load({ locals: { user: null }, params: { id: ids[0] } } as never),
    ).rejects.toMatchObject({ status: 401 });
  });

  it("never links across users", async () => {
    const result = await run("bob", bobImage);
    expect(result.newerId).toBeNull();
    expect(result.olderId).toBeNull();
    expect(result.strip).toEqual([bobImage]);
  });
});

const act = (
  name: "addTag" | "removeTag",
  userId: string | null,
  id: string,
  body: Record<string, string>,
) =>
  actions[name]({
    request: new Request("http://x/items", { method: "POST", body: new URLSearchParams(body) }),
    locals: { user: userId ? { id: userId } : null },
    params: { id },
  } as never) as Promise<unknown>;

const tagsOf = async (userId: string, id: string) =>
  ((await run(userId, id)) as unknown as { tags: { id: string; name: string }[] }).tags;

describe("/items/[id] tag actions", () => {
  it("adds a tag once and shows it with the known tag names", async () => {
    await act("addTag", "alice", ids[0], { name: " Cats " });
    await act("addTag", "alice", ids[0], { name: "cats" });
    expect((await tagsOf("alice", ids[0])).map((t) => t.name)).toEqual(["Cats"]);
    const data = (await run("alice", ids[1])) as unknown as { knownTags: string[] };
    expect(data.knownTags).toEqual(["Cats"]);
  });

  it("refuses a new tag once the user is at the tag limit, but still reuses existing ones", async () => {
    const existing = (await library(db as never, "alice").tags.listWithCounts()).length;
    stubConfigEnv({ MAX_TAGS_PER_USER: String(existing) });
    expect(await act("addTag", "alice", ids[3], { name: "brand-new-tag" })).toMatchObject({
      status: 413,
    });
    const [known] = await library(db as never, "alice").tags.listWithCounts();
    await act("addTag", "alice", ids[3], { name: known.name });
    expect((await tagsOf("alice", ids[3])).map((t) => t.name)).toContain(known.name);
    vi.unstubAllEnvs();
    stubConfigEnv();
  });

  it("removes a tag from the image only", async () => {
    await act("addTag", "alice", ids[2], { name: "dogs" });
    const [tag] = await tagsOf("alice", ids[2]);
    await act("removeTag", "alice", ids[2], { tagId: tag.id });
    expect(await tagsOf("alice", ids[2])).toEqual([]);
    const data = (await run("alice", ids[2])) as unknown as { knownTags: string[] };
    expect(data.knownTags).toContain("dogs");
  });

  it("rejects a blank name and a bad tag id", async () => {
    expect(await act("addTag", "alice", ids[0], { name: "  " })).toMatchObject({ status: 400 });
    expect(await act("removeTag", "alice", ids[0], { tagId: "nope" })).toMatchObject({
      status: 400,
    });
  });

  it("denies another user's image", async () => {
    await expect(act("addTag", "bob", ids[0], { name: "x" })).rejects.toMatchObject({
      status: 404,
    });
    const [tag] = await tagsOf("alice", ids[0]);
    await expect(act("removeTag", "bob", ids[0], { tagId: tag.id })).rejects.toMatchObject({
      status: 404,
    });
    expect(await tagsOf("alice", ids[0])).toHaveLength(1);
  });

  it("denies signed-out requests", async () => {
    await expect(act("addTag", null, ids[0], { name: "x" })).rejects.toMatchObject({
      status: 401,
    });
    await expect(act("removeTag", null, ids[0], { tagId: "x" })).rejects.toMatchObject({
      status: 401,
    });
  });

  it("tags a note and a link with the same tag as an image", async () => {
    const [{ id: link }] = await db
      .insert(items)
      .values({
        userId: "alice",
        kind: "link",
        url: "https://example.com/a",
        normalizedUrl: "https://example.com/a",
        fetchStatus: "pending",
      })
      .returning({ id: items.id });
    await act("addTag", "alice", ids[5], { name: "shared" });
    await act("addTag", "alice", note, { name: "Shared" });
    await act("addTag", "alice", link, { name: "shared" });
    const [onImage] = await tagsOf("alice", ids[5]);
    const noteData = (await run("alice", note)) as unknown as { kind: string; tags: unknown[] };
    const linkData = (await run("alice", link)) as unknown as { kind: string; tags: unknown[] };
    expect(noteData.kind).toBe("note");
    expect(noteData.tags).toEqual([onImage]);
    expect(linkData.kind).toBe("link");
    expect(linkData.tags).toEqual([onImage]);
    await act("removeTag", "alice", note, { tagId: onImage.id });
    expect((await run("alice", note)) as unknown as { tags: unknown[] }).toMatchObject({
      tags: [],
    });
    expect(await tagsOf("alice", ids[5])).toEqual([onImage]);
  });

  it("404s for a trashed note instead of claiming the tag was added", async () => {
    const [{ id: gone }] = await db
      .insert(items)
      .values({ userId: "alice", kind: "note", body: "bin", deletedAt: new Date() })
      .returning({ id: items.id });
    await expect(act("addTag", "alice", gone, { name: "x" })).rejects.toMatchObject({
      status: 404,
    });
  });

  it("leaves another user's tags alone when tagging a note", async () => {
    await act("addTag", "alice", note, { name: "mine-only" });
    const bobData = (await run("bob", bobImage)) as unknown as {
      tags: unknown[];
      knownTags: string[];
    };
    expect(bobData.tags).toEqual([]);
    expect(bobData.knownTags).not.toContain("mine-only");
  });

  it("applies the canonical tag when adding by alias and suggests aliases", async () => {
    const { library } = await import("../../../lib/server/library");
    const lib = library(db as never, "alice");
    const tag = await lib.tags.insert({ name: "humor" });
    await lib.tags.addAlias(tag.id, "lol");
    await act("addTag", "alice", ids[7], { name: "LOL" });
    expect((await tagsOf("alice", ids[7])).map((t) => t.name)).toEqual(["humor"]);
    const data = (await run("alice", ids[7])) as unknown as { knownTags: string[] };
    expect(data.knownTags).toEqual(expect.arrayContaining(["humor", "lol"]));
  });

  it("denies another user's note and a missing item", async () => {
    await expect(act("addTag", "bob", note, { name: "x" })).rejects.toMatchObject({
      status: 404,
    });
    await expect(
      act("addTag", "alice", "00000000-0000-4000-8000-000000000000", { name: "x" }),
    ).rejects.toMatchObject({ status: 404 });
  });

  it("reports the group an image belongs to, or null", async () => {
    expect((await run("alice", ids[30])).item.groupId).toBeNull();
    const [{ id: setId }] = await db
      .insert(items)
      .values({ userId: "alice", kind: "set" })
      .returning({ id: items.id });
    const [{ id: member }] = await db
      .insert(items)
      .values({ userId: "alice", kind: "image", ...imageFile(), groupId: setId, position: 0 })
      .returning({ id: items.id });
    expect((await run("alice", member)).item.groupId).toBe(setId);
  });
});

describe("/items/[id] load for a group", () => {
  it("opens the group at the position in the URL and hides it from other users", async () => {
    const { createGroup, addMember } = await import("../../../lib/server/groups");
    const group = await createGroup(db as never, "alice", { title: "Trip" });
    await addMember(db as never, "alice", group.id, ids[0]);
    await addMember(db as never, "alice", group.id, ids[1]);
    const open = (userId: string, n?: string) =>
      load({
        locals: { user: { id: userId } },
        params: { id: group.id },
        url: new URL(`http://x/items/${group.id}${n ? `?n=${n}` : ""}`),
      } as never) as Promise<{ kind: string; position: number; item: { id: string } }>;
    expect(await open("alice", "2")).toMatchObject({
      kind: "group",
      position: 2,
      item: { id: ids[1] },
    });
    await expect(open("bob")).rejects.toMatchObject({ status: 404 });
  });

  it("loads the history and tags of the current image and tags it by position", async () => {
    const { createGroup, addMember } = await import("../../../lib/server/groups");
    const group = await createGroup(db as never, "alice", { title: "Tagged" });
    await addMember(db as never, "alice", group.id, ids[2]);
    await addMember(db as never, "alice", group.id, ids[3]);
    const url = new URL(`http://x/items/${group.id}?n=2`);
    const form = (fields: Record<string, string>) => {
      const body = new FormData();
      for (const [key, value] of Object.entries(fields)) body.set(key, value);
      return new Request(url, { method: "POST", body });
    };
    const call = (userId: string, fields: Record<string, string>) =>
      actions.addTag({
        locals: { user: { id: userId } },
        params: { id: group.id },
        url,
        request: form(fields),
      } as never);
    await call("alice", { name: "Cat" });
    const view = (await load({
      locals: { user: { id: "alice" } },
      params: { id: group.id },
      url,
    } as never)) as { tags: { name: string }[]; events: { kind: string }[] };
    expect(view.tags.map((tag) => tag.name)).toContain("Cat");
    expect(view.events.some((event) => event.kind === "tag_added")).toBe(true);
    const other = (await load({
      locals: { user: { id: "alice" } },
      params: { id: group.id },
      url: new URL(`http://x/items/${group.id}?n=1`),
    } as never)) as { tags: { name: string }[] };
    expect(other.tags.map((tag) => tag.name)).not.toContain("Cat");
    await expect(call("bob", { name: "Nope" })).rejects.toMatchObject({ status: 404 });
  });

  it("removes a tag from the current image by position, and handles empty groups and signed-out users", async () => {
    const { createGroup, addMember } = await import("../../../lib/server/groups");
    const group = await createGroup(db as never, "alice", { title: "Removal" });
    await addMember(db as never, "alice", group.id, ids[4]);
    const url = new URL(`http://x/items/${group.id}?n=99`);
    const post = (action: "addTag" | "removeTag", userId: string | null, fields: object) => {
      const body = new FormData();
      for (const [key, value] of Object.entries(fields)) body.set(key, String(value));
      return actions[action]({
        locals: { user: userId ? { id: userId } : null },
        params: { id: group.id },
        url,
        request: new Request(url, { method: "POST", body }),
      } as never);
    };
    await post("addTag", "alice", { name: "Temp" });
    const tagsOf = async () =>
      (
        (await load({
          locals: { user: { id: "alice" } },
          params: { id: group.id },
          url,
        } as never)) as { tags: { id: string; name: string }[] }
      ).tags;
    const [tag] = await tagsOf();
    expect(tag.name).toBe("Temp");
    await post("removeTag", "alice", { tagId: tag.id });
    expect(await tagsOf()).toEqual([]);

    await expect(post("addTag", null, { name: "Anon" })).rejects.toMatchObject({ status: 401 });

    const empty = await createGroup(db as never, "alice", { title: "Empty" });
    const emptyUrl = new URL(`http://x/items/${empty.id}`);
    const view = (await load({
      locals: { user: { id: "alice" } },
      params: { id: empty.id },
      url: emptyUrl,
    } as never)) as { tags: unknown[]; events: unknown[] };
    expect(view).toMatchObject({ tags: [], events: [] });
    await expect(
      actions.addTag({
        locals: { user: { id: "alice" } },
        params: { id: empty.id },
        url: emptyUrl,
        request: new Request(emptyUrl, { method: "POST", body: new FormData() }),
      } as never),
    ).rejects.toMatchObject({ status: 404 });
  });
});
