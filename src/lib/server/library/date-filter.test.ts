import { describe, expect, it } from "vite-plus/test";
import { createTestDb, createTestUser, imageFile } from "../db/test-helpers";
import { parseDateFilter } from "../../grid/date-filter";
import { library } from ".";

const d = (iso: string) => new Date(`${iso}T12:00:00Z`);

async function setup() {
  const db = await createTestDb();
  const alice = library(db, await createTestUser(db, "alice"));
  const bob = library(db, await createTestUser(db, "bob"));
  const make = (name: string, values: Partial<Parameters<typeof alice.items.insert>[0]>) =>
    alice.items.insert({ kind: "image", ...imageFile(), title: name, ...values });
  const a = await make("a", {
    createdAt: d("2026-01-01"),
    updatedAt: d("2026-02-10"),
    capturedAt: d("2025-06-01"),
  });
  const b = await make("b", {
    createdAt: d("2026-01-02"),
    updatedAt: d("2026-02-05"),
    capturedAt: d("2025-07-01"),
  });
  const c = await make("c", {
    createdAt: d("2026-01-03"),
    updatedAt: d("2026-02-01"),
    capturedAt: null,
  });
  const note = await alice.items.insert({
    kind: "note",
    title: "note",
    createdAt: d("2026-01-02"),
    updatedAt: d("2026-02-20"),
  });
  await bob.items.insert({ kind: "note", title: "bob", createdAt: d("2026-01-02") });
  const ids = async (query: string, extra = {}) =>
    (
      await alice.items.listBoard({
        limit: 60,
        offset: 0,
        filter: parseDateFilter(new URLSearchParams(query)),
        ...extra,
      })
    ).map((r) => r.title);
  const total = async (query: string) =>
    (await alice.items.countBoard(parseDateFilter(new URLSearchParams(query)))).total;
  return { a, b, c, note, ids, total, alice };
}

describe("board date filter", () => {
  it("filters by a closed range on each field", async () => {
    const { ids, total } = await setup();
    expect((await ids("from=2026-01-02&to=2026-01-02")).sort()).toEqual(["b", "note"]);
    expect((await ids("from=2026-01-02&to=2026-01-03")).sort()).toEqual(["b", "c", "note"]);
    expect(await total("from=2026-01-02&to=2026-01-03")).toBe(3);
    expect((await ids("field=changed&from=2026-02-05&to=2026-02-10")).sort()).toEqual(["a", "b"]);
    expect((await ids("field=taken&from=2025-06-01&to=2025-06-30")).sort()).toEqual(["a"]);
  });

  it("supports open-ended ranges and a single day", async () => {
    const { ids } = await setup();
    expect((await ids("field=changed&from=2026-02-10")).sort()).toEqual(["a", "note"]);
    expect((await ids("field=changed&to=2026-02-01")).sort()).toEqual(["c"]);
    expect(await ids("field=changed&from=2026-02-05&to=2026-02-05")).toEqual(["b"]);
  });

  it("includes the whole local day when a time zone is given", async () => {
    const { ids } = await setup();
    expect(await ids("field=changed&from=2026-02-05&to=2026-02-05&tz=840")).toEqual([]);
    expect(await ids("field=changed&from=2026-02-05&to=2026-02-05&tz=-660")).toEqual(["b"]);
  });

  it("excludes notes and missing capture dates when filtering by taken", async () => {
    const { ids } = await setup();
    expect((await ids("field=taken&from=2020-01-01")).sort()).toEqual(["a", "b"]);
  });

  it("sorts by each field in both directions, with nulls last for taken", async () => {
    const { ids } = await setup();
    const uploaded = await ids("");
    expect([uploaded[0], uploaded[3]]).toEqual(["c", "a"]);
    expect(await ids("field=changed")).toEqual(["note", "a", "b", "c"]);
    expect(await ids("field=changed&sort=oldest")).toEqual(["c", "b", "a", "note"]);
    expect(await ids("field=taken")).toEqual(["b", "a", expect.any(String), expect.any(String)]);
    expect((await ids("field=taken&sort=oldest")).slice(0, 2)).toEqual(["a", "b"]);
    expect(await ids("sort=oldest")).toEqual((await ids("")).slice().reverse());
  });

  it("pages stably with ties", async () => {
    const { ids } = await setup();
    const whole = await ids("");
    const pages = [
      ...(await ids("", { limit: 2, offset: 0 })),
      ...(await ids("", { limit: 2, offset: 2 })),
    ];
    expect(pages).toEqual(whole);
  });

  it("scopes filtered counts to the owner", async () => {
    const { total } = await setup();
    expect(await total("from=2026-01-02&to=2026-01-02")).toBe(2);
  });
});
