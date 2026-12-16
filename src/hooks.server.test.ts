import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { stubConfigEnv } from "./lib/server/test-env";

const getSession = vi.fn<(...args: unknown[]) => Promise<unknown>>();
const getTheme = vi.fn<() => Promise<string>>();
const library = vi.fn<(...args: unknown[]) => unknown>((..._args) => ({ settings: { getTheme } }));
vi.mock("./lib/server/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("./lib/server/db", () => ({ db: { name: "db" } }));
vi.mock("./lib/server/library", () => ({ library }));
vi.mock("$app/env", () => ({ building: false }));
vi.mock("better-auth/svelte-kit", () => ({
  svelteKitHandler: ({ event, resolve }: { event: unknown; resolve: Function }) => resolve(event),
}));

stubConfigEnv();
const { handle } = await import("./hooks.server");

const session = { createdAt: "2026-03-01T12:00:00.000Z" };

function run(path: string, renders = true) {
  const locals = {} as {
    getTheme?: () => Promise<string>;
    user?: unknown;
    sessionCreatedAt?: Date | null;
  };
  const resolve = vi.fn<(e: unknown, opts: { transformPageChunk: Function }) => Promise<Response>>(
    async (_e, opts) =>
      new Response(
        renders
          ? await opts.transformPageChunk({ html: '<html lang="en"%magpie.theme%>' })
          : "binary",
      ),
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
    getSession.mockResolvedValue({ user: { id: "u" }, session });
    getTheme.mockResolvedValue("dark");
    const { result, locals } = run("/");
    expect(await (await result).text()).toBe('<html lang="en" data-theme="dark">');
    expect(library).toHaveBeenCalledWith({ name: "db" }, "u");
    expect(await locals.getTheme!()).toBe("dark");
  });

  it("reads the theme once per request however often it is asked for", async () => {
    getSession.mockResolvedValue({ user: { id: "u" }, session });
    getTheme.mockResolvedValue("dark");
    const { result, locals } = run("/");
    await result;
    await locals.getTheme!();
    expect(getTheme).toHaveBeenCalledTimes(1);
  });

  it.each(["/items/abc/thumbnail", "/api/upload"])(
    "does not read settings for %s, which renders no html",
    async (path) => {
      getSession.mockResolvedValue({ user: { id: "u" }, session });
      await run(path, false).result;
      expect(library).not.toHaveBeenCalled();
      expect(getTheme).not.toHaveBeenCalled();
    },
  );

  it("adds the security headers to every response", async () => {
    getSession.mockResolvedValue({ user: { id: "u" }, session });
    for (const [path, renders] of [
      ["/", true],
      ["/items/abc/thumbnail", false],
    ] as const) {
      const response = await run(path, renders).result;
      expect(response.headers.get("x-content-type-options")).toBe("nosniff");
      expect(response.headers.get("x-frame-options")).toBe("DENY");
      expect(response.headers.get("referrer-policy")).toBe("same-origin");
    }
  });

  it("follows the device when signed out", async () => {
    getSession.mockResolvedValue(null);
    const { result } = run("/login");
    expect(await (await result).text()).toBe('<html lang="en">');
    expect(library).not.toHaveBeenCalled();
  });

  it("still redirects signed-out visitors", async () => {
    getSession.mockResolvedValue(null);
    await expect(run("/").result).rejects.toMatchObject({ status: 303, location: "/login" });
  });

  it("returns 401 for signed-out API requests", async () => {
    getSession.mockResolvedValue(null);
    await expect(run("/api/upload").result).rejects.toMatchObject({ status: 401 });
  });

  it.each(["/loginfoo", "/setup-anything"])(
    "redirects signed-out visitors from %s",
    async (path) => {
      getSession.mockResolvedValue(null);
      await expect(run(path).result).rejects.toMatchObject({ status: 303, location: "/login" });
    },
  );

  it.each(["/login", "/setup", "/api/auth/passkey/generate-authenticate-options"])(
    "lets signed-out users reach %s",
    async (path) => {
      getSession.mockResolvedValue(null);
      const { result, locals } = run(path);
      await result;
      expect(locals.user).toBeNull();
      expect(locals.sessionCreatedAt).toBeNull();
    },
  );

  it("populates locals.user for signed-in users, including on open routes", async () => {
    const user = { id: "u1", name: "Sam" };
    getSession.mockResolvedValue({ user, session });
    getTheme.mockResolvedValue("dark");
    for (const path of ["/items", "/login"]) {
      const { result, locals } = run(path);
      await result;
      expect(locals.user).toBe(user);
      expect(locals.sessionCreatedAt).toEqual(new Date(session.createdAt));
    }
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
