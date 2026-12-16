import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { inviteHeader, setupTokenHeader } from "./auth-context";
import { inviteFetch, setInviteToken, setSetupToken } from "./auth-client";

const fetchMock = vi.fn<typeof fetch>(async () => new Response("ok"));

afterEach(() => {
  setInviteToken(undefined);
  setSetupToken(undefined);
  fetchMock.mockClear();
  vi.unstubAllGlobals();
});

const sentHeaders = () => new Headers(fetchMock.mock.calls[0]![1]?.headers);

describe("inviteFetch", () => {
  it("adds the invite header while a token is set and keeps other headers", async () => {
    vi.stubGlobal("fetch", fetchMock);
    setInviteToken("tok");
    await inviteFetch("/api/auth/passkey/verify-registration", { headers: { a: "1" } });
    expect(sentHeaders().get(inviteHeader)).toBe("tok");
    expect(sentHeaders().get("a")).toBe("1");
  });

  it("sends no invite header once the token is cleared", async () => {
    vi.stubGlobal("fetch", fetchMock);
    setInviteToken("tok");
    setInviteToken(undefined);
    await inviteFetch("/x");
    expect(sentHeaders().has(inviteHeader)).toBe(false);
  });

  it("adds the trimmed setup token header alongside the invite, and drops it once cleared", async () => {
    vi.stubGlobal("fetch", fetchMock);
    setInviteToken("tok");
    setSetupToken("  setup-token ");
    await inviteFetch("/x");
    expect(sentHeaders().get(setupTokenHeader)).toBe("setup-token");
    expect(sentHeaders().get(inviteHeader)).toBe("tok");
    fetchMock.mockClear();
    setSetupToken(undefined);
    await inviteFetch("/x");
    expect(sentHeaders().has(setupTokenHeader)).toBe(false);
  });

  it("sends the setup token even without an invite", async () => {
    vi.stubGlobal("fetch", fetchMock);
    setSetupToken("setup-token");
    await inviteFetch("/x");
    expect(sentHeaders().get(setupTokenHeader)).toBe("setup-token");
    expect(sentHeaders().has(inviteHeader)).toBe(false);
  });
});
