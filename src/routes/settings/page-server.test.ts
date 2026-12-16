import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { setupAuth } from "../../lib/server/auth/test-helpers";
import { stubConfigEnv } from "../../lib/server/test-env";
import { createTestDb } from "../../lib/server/db/test-helpers";
import { items, user } from "../../lib/server/db/schema";
import { library } from "../../lib/server/library";

const getTheme = () => library(testDb as never, "u").settings.getTheme();

const testDb = await createTestDb();
await testDb.insert(user).values({ id: "u", name: "U", email: "u@example.com" });
await testDb.insert(user).values({ id: "v", name: "V", email: "v@example.com" });
vi.mock("../../lib/server/db", () => ({ db: testDb }));
const authEnv = await setupAuth({ passwordAuth: true });
await authEnv.addUser("u");
await authEnv.addUser("with-password");
await authEnv.addPassword("with-password", "sam", "correct horse battery");
vi.mock("../../lib/server/auth", () => ({
  auth: { api: { listPasskeys: async () => [] } },
  getAuthAdapter: async () => authEnv.adapter,
}));

const { actions, load } = await import("./+page.server");

const loadFor = (userId: string) =>
  load({
    locals: { user: { id: userId }, getTheme: async () => "device" },
    request: new Request("http://x/settings"),
  } as never) as Promise<{
    password: { enabled: boolean; username: string | null; hasPassword: boolean };
  }>;

const post = (theme: string, signedIn = true) =>
  actions.theme({
    request: new Request("http://x/settings?/theme", {
      method: "POST",
      body: new URLSearchParams({ theme }),
    }),
    locals: { user: signedIn ? { id: "u" } : null },
  } as never);

describe("settings page server", () => {
  beforeEach(() => stubConfigEnv());
  afterEach(() => vi.unstubAllEnvs());

  it("loads the form with the current theme", async () => {
    const result = (await load({
      locals: { user: { id: "u" }, getTheme: async () => "dark" },
      request: new Request("http://x/settings"),
    } as never)) as {
      themeForm: { data: { theme: string } };
    };
    expect(result.themeForm.data.theme).toBe("dark");
  });

  it("saves a valid theme for the signed-in user", async () => {
    await post("light");
    expect(await getTheme()).toBe("light");
  });

  it("rejects an invalid theme without saving", async () => {
    const result = await post("neon");
    expect(result).toMatchObject({ status: 400 });
    expect(await getTheme()).toBe("light");
  });

  it("rejects signed-out requests", async () => {
    await expect(post("dark", false)).rejects.toMatchObject({ status: 401 });
    expect(await getTheme()).toBe("light");
  });

  it("rejects signed-out loads", async () => {
    await expect(
      load({
        locals: { user: null },
        request: new Request("http://x/settings"),
      } as never),
    ).rejects.toMatchObject({ status: 401 });
  });

  it("reports no password for a user who never set one", async () => {
    stubConfigEnv({ PASSWORD_AUTH: "on" });
    expect((await loadFor("u")).password).toEqual({
      enabled: true,
      username: null,
      hasPassword: false,
    });
  });

  it("reports the username and password for a user who has one", async () => {
    stubConfigEnv({ PASSWORD_AUTH: "on" });
    expect((await loadFor("with-password")).password).toEqual({
      enabled: true,
      username: "sam",
      hasPassword: true,
    });
  });

  it("reports nothing about passwords when password sign-in is off", async () => {
    stubConfigEnv({ PASSWORD_AUTH: "off" });
    expect((await loadFor("with-password")).password).toEqual({
      enabled: false,
      username: null,
      hasPassword: false,
    });
  });

  describe("shortcuts", () => {
    const shortcuts = () => library(testDb as never, "u").shortcuts.list();
    const send = (name: "shortcut" | "shortcutsReset", fields: [string, string][], userId = "u") =>
      actions[name]({
        request: new Request("http://x/settings", {
          method: "POST",
          body: new URLSearchParams(fields),
        }),
        locals: { user: userId ? { id: userId } : null },
      } as never);

    it("saves, replaces and resets an override for the signed-in user", async () => {
      await send("shortcut", [
        ["actionId", "detail.newer"],
        ["keys", "n"],
        ["keys", "ArrowUp"],
      ]);
      expect(await shortcuts()).toEqual({ "detail.newer": ["n", "ArrowUp"] });
      await send("shortcut", [
        ["actionId", "detail.newer"],
        ["keys", "m"],
      ]);
      expect(await shortcuts()).toEqual({ "detail.newer": ["m"] });
      await send("shortcut", [["actionId", "detail.newer"]]);
      expect(await shortcuts()).toEqual({});
    });

    it("rejects an invalid action id or too many keys without saving", async () => {
      expect(
        await send("shortcut", [
          ["actionId", "Not Valid"],
          ["keys", "n"],
        ]),
      ).toMatchObject({
        status: 400,
      });
      expect(
        await send("shortcut", [
          ["actionId", "detail.back"],
          ...["1", "2", "3", "4", "5"].map((k): [string, string] => ["keys", k]),
        ]),
      ).toMatchObject({ status: 400 });
      expect(await shortcuts()).toEqual({});
    });

    it("rejects an action id that is not in the catalog and stores nothing", async () => {
      expect(
        await send("shortcut", [
          ["actionId", "made.up-action"],
          ["keys", "n"],
        ]),
      ).toMatchObject({ status: 400 });
      expect(await shortcuts()).toEqual({});
    });

    it("resets every override of the signed-in user only", async () => {
      await send("shortcut", [
        ["actionId", "detail.back"],
        ["keys", "x"],
      ]);
      await send(
        "shortcut",
        [
          ["actionId", "detail.back"],
          ["keys", "y"],
        ],
        "v",
      );
      await send("shortcutsReset", []);
      expect(await shortcuts()).toEqual({});
      expect(await library(testDb as never, "v").shortcuts.list()).toEqual({
        "detail.back": ["y"],
      });
    });

    it("rejects signed-out requests", async () => {
      await expect(
        send(
          "shortcut",
          [
            ["actionId", "detail.back"],
            ["keys", "x"],
          ],
          "",
        ),
      ).rejects.toMatchObject({ status: 401 });
      await expect(send("shortcutsReset", [], "")).rejects.toMatchObject({ status: 401 });
      expect(await shortcuts()).toEqual({});
    });
  });
});

describe("settings load usage", () => {
  beforeEach(() => stubConfigEnv());
  afterEach(() => vi.unstubAllEnvs());

  it("returns the signed-in user's storage usage only", async () => {
    await testDb.insert(user).values({ id: "other", name: "O", email: "o@example.com" });
    await testDb.insert(items).values([
      {
        userId: "u",
        kind: "image",
        storageKey: "k/1",
        mimeType: "image/png",
        sizeBytes: 100,
        thumbnailSizeBytes: 10,
      },
      {
        userId: "other",
        kind: "image",
        storageKey: "k/2",
        mimeType: "image/png",
        sizeBytes: 9000,
        thumbnailSizeBytes: 900,
      },
    ]);
    const data = (await loadFor("u")) as unknown as { usage: { totalBytes: number } };
    expect(data.usage.totalBytes).toBe(110);
  });
});
