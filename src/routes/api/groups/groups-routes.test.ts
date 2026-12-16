import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { eq } from "drizzle-orm";
import { items } from "../../../lib/server/db/schema";
import { createTestDb, createTestUser, imageFile } from "../../../lib/server/db/test-helpers";
import { addMember, createGroup, getGroup } from "../../../lib/server/groups";

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("../../../lib/server/db", () => ({
  get db() {
    return state.db;
  },
}));

const append = await import("./append/+server");
const group = await import("./[id]/+server");
const fromImages = await import("./from-images/+server");
const member = await import("../group-members/[imageId]/+server");

type Db = Awaited<ReturnType<typeof createTestDb>>;
let db: Db;
let uid: string;

beforeEach(async () => {
  db = await createTestDb();
  uid = await createTestUser(db, "u1");
  state.db = db;
});

const json = (body: unknown, method = "POST") =>
  new Request("http://localhost/x", { method, body: JSON.stringify(body) });

async function image(name: string) {
  const [row] = await db
    .insert(items)
    .values({ userId: uid, kind: "image", ...imageFile(), originalName: name })
    .returning();
  return row;
}

describe("POST /api/groups/append", () => {
  const call = (body: unknown, u: unknown = { id: uid }) =>
    append.POST({ request: json(body), locals: { user: u } } as never);

  it("requires sign-in", async () => {
    await expect(call({}, null)).rejects.toMatchObject({ status: 401 });
  });

  it("groups two images and returns the new group id", async () => {
    const [a, b] = [await image("a"), await image("b")];
    const res = await call({ targetId: a.id, imageId: b.id });
    const { groupId } = await res.json();
    expect((await getGroup(db, uid, groupId))!.members.map((m) => m.id)).toEqual([a.id, b.id]);
  });

  it("validates the body", async () => {
    await expect(call({ imageId: "x" })).rejects.toMatchObject({ status: 400 });
    await expect(call({ targetId: "x" })).rejects.toMatchObject({ status: 400 });
    await expect(call({ targetId: "x", imageId: "y", position: "1" })).rejects.toMatchObject({
      status: 400,
    });
    await expect(
      append.POST({
        request: new Request("http://localhost/x", { method: "POST", body: "nope" }),
        locals: { user: { id: uid } },
      } as never),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      append.POST({ request: json([1]), locals: { user: { id: uid } } } as never),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("rejects malformed ids with 400", async () => {
    await expect(call({ targetId: "abc", imageId: crypto.randomUUID() })).rejects.toMatchObject({
      status: 400,
    });
  });

  it("maps group errors to HTTP statuses", async () => {
    const a = await image("a");
    await expect(call({ targetId: crypto.randomUUID(), imageId: a.id })).rejects.toMatchObject({
      status: 404,
    });
    await expect(call({ targetId: a.id, imageId: a.id })).rejects.toMatchObject({ status: 400 });
  });

  it("rethrows unexpected errors", async () => {
    state.db = null;
    await expect(
      call({ targetId: crypto.randomUUID(), imageId: crypto.randomUUID() }),
    ).rejects.not.toMatchObject({ status: 400 });
  });
});

describe("POST /api/groups/from-images", () => {
  const call = (body: unknown, u: unknown = { id: uid }) =>
    fromImages.POST({ request: json(body), locals: { user: u } } as never);

  it("requires sign-in", async () => {
    await expect(call({ ids: [] }, null)).rejects.toMatchObject({ status: 401 });
  });

  it("groups the images in one request and says which were grouped", async () => {
    const [a, b, c] = [await image("a"), await image("b"), await image("c")];
    const body = await (await call({ ids: [a.id, b.id, c.id] })).json();
    expect(body.grouped).toEqual([a.id, b.id, c.id]);
    expect((await getGroup(db, uid, body.groupId))!.members).toHaveLength(3);
  });

  it("validates the body and maps group errors", async () => {
    const a = await image("a");
    await expect(call({})).rejects.toMatchObject({ status: 400 });
    await expect(call({ ids: ["nope", a.id] })).rejects.toMatchObject({ status: 400 });
    await expect(call({ ids: [a.id] })).rejects.toMatchObject({ status: 400 });
    await expect(call({ ids: Array(201).fill(a.id) })).rejects.toMatchObject({ status: 400 });
  });

  it("404s on another user's image and changes nothing", async () => {
    const other = await createTestUser(db, "u2");
    const mine = await image("mine");
    const [theirs] = await db
      .insert(items)
      .values({ userId: other, kind: "image", ...imageFile(), originalName: "t" })
      .returning();
    await expect(call({ ids: [mine.id, theirs.id] })).rejects.toMatchObject({ status: 404 });
    const rows = await db.select().from(items);
    expect(rows.some((r) => r.kind === "set")).toBe(false);
  });
});

describe("DELETE /api/groups/[id]", () => {
  const call = (id: string, u: unknown = { id: uid }) =>
    group.DELETE({ params: { id }, locals: { user: u } } as never);

  it("requires sign-in", async () => {
    await expect(call("x", null)).rejects.toMatchObject({ status: 401 });
  });

  it("ungroups members and deletes the set", async () => {
    const g = await createGroup(db, uid);
    const a = await image("a");
    await addMember(db, uid, g.id, a.id);
    expect((await call(g.id)).status).toBe(200);
    expect(await getGroup(db, uid, g.id)).toBeNull();
    const [row] = await db.select().from(items).where(eq(items.id, a.id));
    expect(row.groupId).toBeNull();
  });

  it("rejects a malformed id with 400", async () => {
    await expect(call("abc")).rejects.toMatchObject({ status: 400 });
  });

  it("404s for unknown groups", async () => {
    await expect(call(crypto.randomUUID())).rejects.toMatchObject({ status: 404 });
  });
});

describe("/api/group-members/[imageId]", () => {
  const patch = (imageId: string, body: unknown, u: unknown = { id: uid }) =>
    member.PATCH({
      params: { imageId },
      request: json(body, "PATCH"),
      locals: { user: u },
    } as never);
  const del = (imageId: string, u: unknown = { id: uid }) =>
    member.DELETE({ params: { imageId }, locals: { user: u } } as never);

  async function grouped() {
    const g = await createGroup(db, uid);
    const images = [await image("a"), await image("b"), await image("c")];
    for (const i of images) await addMember(db, uid, g.id, i.id);
    return { g, images };
  }

  it("requires sign-in", async () => {
    await expect(patch("x", { position: 0 }, null)).rejects.toMatchObject({ status: 401 });
    await expect(del("x", null)).rejects.toMatchObject({ status: 401 });
  });

  it("moves a member", async () => {
    const { g, images } = await grouped();
    expect((await patch(images[2].id, { position: 0 })).status).toBe(200);
    expect((await getGroup(db, uid, g.id))!.members.map((m) => m.originalName)).toEqual([
      "c",
      "a",
      "b",
    ]);
  });

  it("requires an integer position and a grouped image", async () => {
    const { images } = await grouped();
    await expect(patch(images[0].id, {})).rejects.toMatchObject({ status: 400 });
    await expect(patch(images[0].id, { position: 0.5 })).rejects.toMatchObject({ status: 400 });
    const loose = await image("z");
    await expect(patch(loose.id, { position: 0 })).rejects.toMatchObject({ status: 400 });
  });

  it("rejects malformed ids and 404s unknown images on move", async () => {
    await expect(patch("abc", { position: 0 })).rejects.toMatchObject({ status: 400 });
    await expect(del("abc")).rejects.toMatchObject({ status: 400 });
    await expect(patch(crypto.randomUUID(), { position: 0 })).rejects.toMatchObject({
      status: 404,
    });
  });

  it("removes a member", async () => {
    const { g, images } = await grouped();
    expect((await del(images[0].id)).status).toBe(200);
    expect((await getGroup(db, uid, g.id))!.members.map((m) => m.originalName)).toEqual(["b", "c"]);
  });
});

describe("per-user scoping", () => {
  it("404s on another user's group and member", async () => {
    const other = await createTestUser(db, "u2");
    const g = await createGroup(db, other);
    const [theirs] = await db
      .insert(items)
      .values({ userId: other, kind: "image", ...imageFile(), originalName: "t" })
      .returning();
    await addMember(db, other, g.id, theirs.id);
    await expect(
      group.DELETE({ params: { id: g.id }, locals: { user: { id: uid } } } as never),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      member.PATCH({
        params: { imageId: theirs.id },
        request: json({ position: 0 }, "PATCH"),
        locals: { user: { id: uid } },
      } as never),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      append.POST({
        request: json({ targetId: g.id, imageId: theirs.id }),
        locals: { user: { id: uid } },
      } as never),
    ).rejects.toMatchObject({ status: 404 });
    expect((await getGroup(db, other, g.id))!.members).toHaveLength(1);
  });
});
