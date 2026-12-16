import { describe, expect, it } from "vite-plus/test";
import { load } from "./+layout.server";

const run = (user: unknown, theme = "device") =>
  load({ locals: { user, getTheme: async () => theme } } as never);

describe("root layout load", () => {
  it("reports a signed-in user and their theme", async () => {
    expect(await run({ id: "u", name: "Ada" }, "dark")).toEqual({
      signedIn: true,
      account: { name: "Ada", entries: ["settings", "invites", "shortcuts", "sign-out"] },
      theme: "dark",
    });
  });

  it("reports no user when signed out", async () => {
    expect(await run(null)).toEqual({ signedIn: false, account: null, theme: "device" });
  });
});
