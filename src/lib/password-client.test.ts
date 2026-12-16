import { describe, expect, it, vi } from "vite-plus/test";
import { createPasswordClients, passwordPaths } from "./password-client";

function setup() {
  const post = vi.fn<(path: string, init: { method: "POST"; body: unknown }) => Promise<unknown>>();
  post.mockResolvedValue({ data: { ok: true } });
  return { post, ...createPasswordClients(post as never) };
}

describe("password client", () => {
  it("posts sign-in and sign-up bodies to their endpoints", async () => {
    const { post, access } = setup();
    await access.signIn({ username: "sam", password: "pw" });
    await access.signUp({ context: "{}", username: "sam", password: "pw" });
    expect(post).toHaveBeenNthCalledWith(1, passwordPaths.signIn, {
      method: "POST",
      body: { username: "sam", password: "pw" },
    });
    expect(post).toHaveBeenNthCalledWith(2, passwordPaths.signUp, {
      method: "POST",
      body: { context: "{}", username: "sam", password: "pw" },
    });
  });

  it("posts set and remove for settings", async () => {
    const { post, settings } = setup();
    await settings.set({ newPassword: "new", currentPassword: "old" });
    await settings.remove("old");
    expect(post).toHaveBeenNthCalledWith(1, passwordPaths.set, {
      method: "POST",
      body: { newPassword: "new", currentPassword: "old" },
    });
    expect(post).toHaveBeenNthCalledWith(2, passwordPaths.remove, {
      method: "POST",
      body: { currentPassword: "old" },
    });
  });

  it("returns what the server answered", async () => {
    const { post, access } = setup();
    post.mockResolvedValue({ error: { message: "Wrong username or password" } });
    expect(await access.signIn({ username: "a", password: "b" })).toEqual({
      error: { message: "Wrong username or password" },
    });
  });
});
