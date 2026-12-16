import { describe, expect, it, vi } from "vite-plus/test";
import { createTestUser } from "../lib/server/db/test-helpers";
import { library } from "../lib/server/library";

vi.mock("../lib/server/db", async () => {
  const { createTestDb } = await import("../lib/server/db/test-helpers");
  return { db: await createTestDb() };
});

const { db } = await import("../lib/server/db");
const { load } = await import("./+layout.server");

await createTestUser(db as never, "u");
await createTestUser(db as never, "other");
await library(db as never, "u").shortcuts.set("detail.newer", ["n"]);
await library(db as never, "other").shortcuts.set("detail.newer", ["z"]);
await library(db as never, "other").shortcuts.set("removed.action", ["q"]);

const run = (user: unknown, theme = "device") =>
  load({ locals: { user, getTheme: async () => theme } } as never);

describe("root layout load", () => {
  it("reports a signed-in user, their theme and their own shortcut overrides", async () => {
    expect(await run({ id: "u", name: "Ada" }, "dark")).toEqual({
      signedIn: true,
      account: { name: "Ada", entries: ["settings", "invites", "shortcuts", "sign-out"] },
      theme: "dark",
      shortcuts: { "detail.newer": ["n"] },
    });
  });

  it("leaves out stored overrides for actions that no longer exist", async () => {
    const data = (await run({ id: "other", name: "Bo" })) as { shortcuts: object };
    expect(data.shortcuts).toEqual({ "detail.newer": ["z"] });
  });

  it("reports no user and no overrides when signed out", async () => {
    expect(await run(null)).toEqual({
      signedIn: false,
      account: null,
      theme: "device",
      shortcuts: {},
    });
  });
});
