import { describe, expect, it, vi } from "vite-plus/test";
import { createTestDb } from "../../lib/server/db/test-helpers";
import { user } from "../../lib/server/db/schema";
import { library } from "../../lib/server/library";

const getTheme = () => library(testDb as never, "u").settings.getTheme();

const testDb = await createTestDb();
await testDb.insert(user).values({ id: "u", name: "U", email: "u@example.com" });
vi.mock("../../lib/server/db", () => ({ db: testDb }));
vi.mock("../../lib/server/auth", () => ({ auth: { api: { listPasskeys: async () => [] } } }));

const { actions, load } = await import("./+page.server");

const post = (theme: string, signedIn = true) =>
  actions.theme({
    request: new Request("http://x/settings?/theme", {
      method: "POST",
      body: new URLSearchParams({ theme }),
    }),
    locals: { user: signedIn ? { id: "u" } : null },
  } as never);

describe("settings page server", () => {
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
});
