import { describe, expect, it, vi } from "vite-plus/test";
import { createTestUser } from "../../../lib/server/db/test-helpers";
import { library } from "../../../lib/server/library";

vi.mock("../../../lib/server/db", async () => {
  const { createTestDb } = await import("../../../lib/server/db/test-helpers");
  return { db: await createTestDb() };
});

const { db } = await import("../../../lib/server/db");
const { stubConfigEnv } = await import("../../../lib/server/test-env");
stubConfigEnv();
const { load, actions } = await import("./+page.server");

await createTestUser(db as never, "alice");
await createTestUser(db as never, "bob");
const alice = library(db as never, "alice");
const bob = library(db as never, "bob");
const humor = await alice.tags.insert({ name: "humor" });
await bob.tags.insert({ name: "secret" });

const locals = (id: string | null) => ({ user: id ? { id } : null });
const get = (userId: string | null, name: string) =>
  load({ locals: locals(userId), params: { name } } as never) as Promise<{
    tag: { id: string; name: string };
    aliases: { id: string; alias: string }[];
  }>;
const post = (
  action: "addAlias" | "removeAlias",
  userId: string | null,
  name: string,
  body: Record<string, string>,
) =>
  (actions[action] as (event: never) => Promise<unknown>)({
    locals: locals(userId),
    params: { name },
    request: new Request("http://x", {
      method: "POST",
      body: new URLSearchParams(body),
    }),
  } as never);

const status = async (promise: Promise<unknown>) => {
  try {
    const result = (await promise) as { status?: number; form?: { message?: string } };
    return result.status ?? 200;
  } catch (e) {
    return (e as { status: number }).status;
  }
};

describe("/tags/[name] load", () => {
  it("returns the tag and its aliases to the owner", async () => {
    await alice.tags.addAlias(humor.id, "funny");
    const data = await get("alice", "humor");
    expect(data.tag.name).toBe("humor");
    expect(data.aliases.map((a) => a.alias)).toEqual(["funny"]);
  });

  it("redirects an alias to the canonical tag page", async () => {
    await expect(get("alice", "funny")).rejects.toMatchObject({
      status: 307,
      location: "/tags/humor",
    });
  });

  it("redirects a different spelling of the name to the canonical page", async () => {
    await expect(get("alice", "HUMOR")).rejects.toMatchObject({ status: 307 });
  });

  it("404s for a missing tag and for another user's tag", async () => {
    expect(await status(get("alice", "nothing"))).toBe(404);
    expect(await status(get("alice", "secret"))).toBe(404);
    expect(await status(get("bob", "humor"))).toBe(404);
  });

  it("denies an unauthenticated visitor", async () => {
    expect(await status(get(null, "humor"))).toBe(401);
  });
});

describe("/tags/[name] actions", () => {
  it("adds an alias for the owner", async () => {
    expect(await status(post("addAlias", "alice", "humor", { alias: "lol" }))).toBe(200);
    expect((await alice.tags.aliasesFor(humor.id)).map((a) => a.alias)).toContain("lol");
  });

  it("rejects a colliding alias and changes nothing", async () => {
    const before = await alice.tags.aliasesFor(humor.id);
    await alice.tags.insert({ name: "meme" });
    expect(await status(post("addAlias", "alice", "humor", { alias: "meme" }))).toBe(409);
    expect(await status(post("addAlias", "alice", "humor", { alias: "lol" }))).toBe(409);
    expect(await alice.tags.aliasesFor(humor.id)).toEqual(before);
  });

  it("rejects a malformed alias id and an over-long alias", async () => {
    expect(await status(post("removeAlias", "alice", "humor", { aliasId: "nope" }))).toBe(400);
    expect(await status(post("addAlias", "alice", "humor", { alias: "x".repeat(101) }))).toBe(400);
  });

  it("rejects an empty alias", async () => {
    expect(await status(post("addAlias", "alice", "humor", { alias: "  " }))).toBe(400);
  });

  it("removes an alias", async () => {
    const [lol] = (await alice.tags.aliasesFor(humor.id)).filter((a) => a.alias === "lol");
    expect(await status(post("removeAlias", "alice", "humor", { aliasId: lol.id }))).toBe(200);
    expect((await alice.tags.aliasesFor(humor.id)).map((a) => a.alias)).not.toContain("lol");
  });

  it("denies another user and anonymous visitors", async () => {
    const [funny] = await alice.tags.aliasesFor(humor.id);
    expect(await status(post("addAlias", "bob", "humor", { alias: "x" }))).toBe(404);
    expect(await status(post("removeAlias", "bob", "humor", { aliasId: funny.id }))).toBe(404);
    expect(await status(post("addAlias", null, "humor", { alias: "x" }))).toBe(401);
    expect(await status(post("removeAlias", null, "humor", { aliasId: funny.id }))).toBe(401);
    expect(await alice.tags.aliasesFor(humor.id)).toHaveLength(1);
  });

  it("does not remove an alias that belongs to a different tag", async () => {
    const meme = await alice.tags.find("meme");
    const added = await alice.tags.addAlias(meme!.tag.id, "dank");
    if (!added.ok) throw new Error("setup");
    expect(await status(post("removeAlias", "alice", "humor", { aliasId: added.alias.id }))).toBe(
      404,
    );
    expect((await alice.tags.aliasesFor(meme!.tag.id)).map((a) => a.alias)).toEqual(["dank"]);
  });
});
