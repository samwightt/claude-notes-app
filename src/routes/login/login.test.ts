import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { stubConfigEnv } from "../../lib/server/test-env";
import { load } from "./+page.server";

afterEach(() => vi.unstubAllEnvs());

describe("/login load", () => {
  it("offers password sign-in when it is on", async () => {
    stubConfigEnv({ PASSWORD_AUTH: "on" });
    expect(await (load as () => unknown)()).toEqual({ passwordAuth: true });
  });

  it("stays passkey-only when password sign-in is off", async () => {
    stubConfigEnv({ PASSWORD_AUTH: "off" });
    expect(await (load as () => unknown)()).toEqual({ passwordAuth: false });
  });
});
