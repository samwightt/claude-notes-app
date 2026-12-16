import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { items } from "../../../lib/server/db/schema";
import { createTestDb, createTestUser, imageFile } from "../../../lib/server/db/test-helpers";
import { addMember, createGroup, getGroup } from "../../../lib/server/groups";
import { createMemoryStorage } from "../../../lib/server/storage/test-helpers";
import { stubConfigEnv } from "../../../lib/server/test-env";

const state = vi.hoisted(() => ({ db: null as unknown, storage: undefined as unknown }));
vi.mock("../../../lib/server/storage", () => ({ getStorage: () => state.storage }));
vi.mock("../../../lib/server/db", () => ({
  get db() {
    return state.db;
  },
}));
const enqueueThumbnail = vi.hoisted(() => vi.fn<(id: string) => Promise<void>>());
vi.mock("../../../lib/server/jobs/queue", () => ({
  enqueueThumbnail,
  enqueueHash: vi.fn<(id: string) => Promise<void>>().mockResolvedValue(),
  enqueueOcr: vi.fn<(id: string, userId: string) => Promise<void>>().mockResolvedValue(),
}));

const { POST } = await import("./+server");

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

let db: Awaited<ReturnType<typeof createTestDb>>;
let uid: string;
let storage: ReturnType<typeof createMemoryStorage>;

beforeEach(async () => {
  stubConfigEnv();
  db = await createTestDb();
  uid = await createTestUser(db, "u1");
  state.db = db;
  storage = createMemoryStorage();
  state.storage = storage;
  enqueueThumbnail.mockReset().mockResolvedValue();
});

function upload(fields: Record<string, string> = {}) {
  const form = new FormData();
  form.set("file", new File([PNG], "a.png"));
  for (const [k, v] of Object.entries(fields)) form.set(k, v);
  const request = new Request("http://localhost/api/upload", {
    method: "POST",
    body: form,
    headers: { "content-length": "1000" },
  });
  return POST({ request, locals: { user: { id: uid } } } as never);
}

async function image(name: string) {
  const [row] = await db
    .insert(items)
    .values({ userId: uid, kind: "image", ...imageFile(), originalName: name })
    .returning();
  return row;
}

describe("POST /api/upload into a group", () => {
  it("appends the upload to a group and queues its thumbnail", async () => {
    const g = await createGroup(db, uid);
    const a = await image("a");
    await addMember(db, uid, g.id, a.id);
    const res = await upload({ groupId: g.id });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.groupId).toBe(g.id);
    expect((await getGroup(db, uid, g.id))!.members.map((m) => m.id)).toEqual([a.id, body.id]);
    expect(enqueueThumbnail).toHaveBeenCalledWith(body.id, uid);
  });

  it("turns a single image target into a set", async () => {
    const a = await image("a");
    const body = await (await upload({ groupId: a.id })).json();
    expect(body.groupId).not.toBe(a.id);
    expect((await getGroup(db, uid, body.groupId))!.members).toHaveLength(2);
  });

  it("inserts after a member with afterItemId", async () => {
    const g = await createGroup(db, uid);
    const [a, b] = [await image("a"), await image("b")];
    await addMember(db, uid, g.id, a.id);
    await addMember(db, uid, g.id, b.id);
    const body = await (await upload({ groupId: g.id, afterItemId: a.id })).json();
    expect((await getGroup(db, uid, g.id))!.members.map((m) => m.id)).toEqual([
      a.id,
      body.id,
      b.id,
    ]);
  });

  it("returns only the id for a plain upload", async () => {
    expect(Object.keys(await (await upload()).json())).toEqual(["id", "exactDuplicates"]);
  });

  it("rejects afterItemId without groupId", async () => {
    await expect(upload({ afterItemId: crypto.randomUUID() })).rejects.toMatchObject({
      status: 400,
    });
  });

  it("rejects malformed ids and non-string group fields", async () => {
    await expect(upload({ groupId: "abc" })).rejects.toMatchObject({ status: 400 });
    await expect(upload({ groupId: "" })).rejects.toMatchObject({ status: 400 });
    const g = await createGroup(db, uid);
    await expect(upload({ groupId: g.id, afterItemId: "abc" })).rejects.toMatchObject({
      status: 400,
    });
    const form = new FormData();
    form.set("file", new File([PNG], "a.png"));
    form.set("groupId", new File(["x"], "g.txt"));
    const request = new Request("http://localhost/api/upload", {
      method: "POST",
      body: form,
      headers: { "content-length": "1000" },
    });
    await expect(POST({ request, locals: { user: { id: uid } } } as never)).rejects.toMatchObject({
      status: 400,
    });
    expect(storage.keys()).toEqual([]);
  });

  it("404s for a missing group and stores nothing", async () => {
    await expect(upload({ groupId: crypto.randomUUID() })).rejects.toMatchObject({ status: 404 });
    expect(await db.select().from(items)).toHaveLength(0);
    expect(storage.keys()).toEqual([]);
    expect(enqueueThumbnail).not.toHaveBeenCalled();
  });

  it("404s for another user's group and stores nothing", async () => {
    const other = await createTestUser(db, "u2");
    const theirs = await createGroup(db, other);
    await expect(upload({ groupId: theirs.id })).rejects.toMatchObject({ status: 404 });
    expect(storage.keys()).toEqual([]);
  });
});
