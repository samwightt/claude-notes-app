import { describe, expect, it } from "vite-plus/test";
import { sql } from "drizzle-orm";
import { createTestDb, createTestUser, imageFile } from "../db/test-helpers";
import { library } from ".";

async function setup() {
  const db = await createTestDb();
  await createTestUser(db, "alice");
  await createTestUser(db, "bob");
  const at = (iso: string) => new Date(iso);
  return { db, alice: library(db, "alice"), bob: library(db, "bob"), at };
}

const query = (monthDays: string[], extra = {}) => ({
  field: "uploaded" as const,
  tz: 0,
  year: 2026,
  monthDays,
  ...extra,
});

describe("items.onThisDay", () => {
  it("returns live items from the same month and day in earlier years, newest first", async () => {
    const { alice, at } = await setup();
    const old = await alice.items.insert({
      kind: "note",
      body: "old",
      createdAt: at("2023-12-16T09:00:00Z"),
    });
    const recent = await alice.items.insert({
      kind: "note",
      body: "recent",
      createdAt: at("2025-12-16T09:00:00Z"),
    });
    await alice.items.insert({
      kind: "note",
      body: "other day",
      createdAt: at("2025-12-17T09:00:00Z"),
    });
    await alice.items.insert({
      kind: "note",
      body: "this year",
      createdAt: at("2026-12-16T01:00:00Z"),
    });
    const rows = await alice.items.onThisDay(query(["12-16"]));
    expect(rows.map((r) => r.id)).toEqual([recent.id, old.id]);
  });

  it("leaves out trashed items and other users' items", async () => {
    const { alice, bob, at } = await setup();
    const kept = await alice.items.insert({
      kind: "note",
      body: "k",
      createdAt: at("2025-12-16T09:00:00Z"),
    });
    const trashed = await alice.items.insert({
      kind: "note",
      body: "t",
      createdAt: at("2024-12-16T09:00:00Z"),
    });
    await alice.items.trash(trashed.id);
    await bob.items.insert({ kind: "note", body: "b", createdAt: at("2025-12-16T09:00:00Z") });
    const rows = await alice.items.onThisDay(query(["12-16"]));
    expect(rows.map((r) => r.id)).toEqual([kept.id]);
  });

  it("matches the day in the viewer's time zone", async () => {
    const { alice, at } = await setup();
    const late = await alice.items.insert({
      kind: "note",
      body: "x",
      createdAt: at("2025-12-15T23:30:00Z"),
    });
    expect((await alice.items.onThisDay(query(["12-16"]))).map((r) => r.id)).toEqual([]);
    expect((await alice.items.onThisDay(query(["12-16"], { tz: 120 }))).map((r) => r.id)).toEqual([
      late.id,
    ]);
  });

  it("does not depend on the database session time zone", async () => {
    const { db, alice, at } = await setup();
    const item = await alice.items.insert({
      kind: "note",
      body: "x",
      createdAt: at("2025-12-16T01:00:00Z"),
    });
    await db.execute(sql`set time zone 'America/Los_Angeles'`);
    expect((await alice.items.onThisDay(query(["12-16"]))).map((r) => r.id)).toEqual([item.id]);
  });

  it("matches February 29 on a February 28 query", async () => {
    const { alice, at } = await setup();
    const leap = await alice.items.insert({
      kind: "note",
      body: "leap",
      createdAt: at("2024-02-29T12:00:00Z"),
    });
    expect(
      (await alice.items.onThisDay(query(["02-28"], { year: 2027 }))).map((r) => r.id),
    ).toEqual([]);
    expect(
      (await alice.items.onThisDay(query(["02-28", "02-29"], { year: 2027 }))).map((r) => r.id),
    ).toEqual([leap.id]);
  });

  it("can use the date a photo was taken, which only images have", async () => {
    const { alice, at } = await setup();
    const photo = await alice.items.insert({
      kind: "image",
      ...imageFile(),
      createdAt: at("2026-01-01T00:00:00Z"),
      capturedAt: at("2022-12-16T15:00:00Z"),
    });
    await alice.items.insert({ kind: "note", body: "n", createdAt: at("2022-12-16T15:00:00Z") });
    const rows = await alice.items.onThisDay(query(["12-16"], { field: "taken" }));
    expect(rows.map((r) => r.id)).toEqual([photo.id]);
  });
});
