import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { stubConfigEnv } from "./lib/server/test-env";

const getSession = vi.fn<(...args: unknown[]) => Promise<unknown>>();
const getTheme = vi.fn<(...args: unknown[]) => Promise<string>>();
vi.mock("./lib/server/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("./lib/server/db", () => ({ db: { name: "db" } }));
vi.mock("./lib/server/settings", () => ({ getTheme }));
vi.mock("$app/env", () => ({ building: false }));
vi.mock("better-auth/svelte-kit", () => ({
  svelteKitHandler: ({ event, resolve }: { event: unknown; resolve: Function }) => resolve(event),
}));

stubConfigEnv();
const { handle } = await import("./hooks.server");

function run(path: string) {
  const locals = {} as { theme?: string; user?: unknown };
  const resolve = vi.fn<(e: unknown, opts: { transformPageChunk: Function }) => Promise<unknown>>(
    async (_e, opts) => ({
      html: opts.transformPageChunk({ html: '<html lang="en"%magpie.theme%>' }),
    }),
  );
  const result = handle({
    event: { request: new Request("http://x"), url: new URL(`http://x${path}`), locals },
    resolve,
  } as never);
  return { result, locals };
}

describe("handle", () => {
  beforeEach(() => vi.resetAllMocks());

  it("applies the signed-in user's theme to the rendered html", async () => {
    getSession.mockResolvedValue({ user: { id: "u" } });
    getTheme.mockResolvedValue("dark");
    const { result, locals } = run("/");
    expect(await result).toEqual({ html: '<html lang="en" data-theme="dark">' });
    expect(getTheme).toHaveBeenCalledWith({ name: "db" }, "u");
    expect(locals.theme).toBe("dark");
  });

  it("follows the device when signed out", async () => {
    getSession.mockResolvedValue(null);
    const { result } = run("/login");
    expect(await result).toEqual({ html: '<html lang="en">' });
    expect(getTheme).not.toHaveBeenCalled();
  });

  it("still redirects signed-out visitors", async () => {
    getSession.mockResolvedValue(null);
    await expect(run("/").result).rejects.toMatchObject({ status: 303, location: "/login" });
  });
});

describe("startup", () => {
  it("refuses to load when the environment is invalid", async () => {
    vi.resetModules();
    stubConfigEnv({ DATABASE_URL: "" });
    await expect(import("./hooks.server")).rejects.toThrow(/DATABASE_URL is required/);
    vi.unstubAllEnvs();
  });
});
