import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const getSession = vi.fn<(...args: unknown[]) => Promise<unknown>>();
const svelteKitHandler = vi.fn<(...args: unknown[]) => Promise<Response>>();

vi.mock("./lib/server/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("better-auth/svelte-kit", () => ({ svelteKitHandler }));
vi.mock("$app/env", () => ({ building: false }));

const { handle } = await import("./hooks.server");

function run(path: string) {
  const event = {
    request: new Request(`http://localhost${path}`),
    url: new URL(`http://localhost${path}`),
    locals: {} as { user?: unknown },
  };
  const resolve = vi.fn<(...args: unknown[]) => unknown>();
  return { event, resolve, result: handle({ event, resolve } as never) };
}

describe("handle", () => {
  beforeEach(() => {
    getSession.mockReset();
    svelteKitHandler.mockReset();
    svelteKitHandler.mockResolvedValue(new Response("ok"));
  });

  it("redirects signed-out page requests to /login", async () => {
    getSession.mockResolvedValue(null);
    const { result } = run("/items");
    await expect(result).rejects.toMatchObject({ status: 303, location: "/login" });
    expect(svelteKitHandler).not.toHaveBeenCalled();
  });

  it("returns 401 for signed-out API requests", async () => {
    getSession.mockResolvedValue(null);
    await expect(run("/api/upload").result).rejects.toMatchObject({ status: 401 });
  });

  it.each(["/login", "/setup", "/api/auth/passkey/generate-authenticate-options"])(
    "lets signed-out users reach %s",
    async (path) => {
      getSession.mockResolvedValue(null);
      const { event, result } = run(path);
      await result;
      expect(event.locals.user).toBeNull();
      expect(svelteKitHandler).toHaveBeenCalledOnce();
    },
  );

  it("still resolves the session on open routes", async () => {
    const user = { id: "u1", name: "Sam" };
    getSession.mockResolvedValue({ user, session: {} });
    const { event, result } = run("/login");
    await result;
    expect(event.locals.user).toBe(user);
  });

  it("populates locals.user and passes the request to Better Auth", async () => {
    const user = { id: "u1", name: "Sam" };
    getSession.mockResolvedValue({ user, session: {} });
    const { event, resolve, result } = run("/items");
    const response = await result;
    expect(event.locals.user).toBe(user);
    expect(getSession).toHaveBeenCalledWith({ headers: event.request.headers });
    expect(svelteKitHandler).toHaveBeenCalledWith(
      expect.objectContaining({ event, resolve, building: false }),
    );
    expect(await response.text()).toBe("ok");
  });
});
