import { describe, expect, it } from "vite-plus/test";
import { load } from "./+layout.server";

const run = (user: unknown, theme = "device") => load({ locals: { user, theme } } as never);

describe("root layout load", () => {
  it("reports a signed-in user and their theme", () => {
    expect(run({ id: "u" }, "dark")).toEqual({ signedIn: true, theme: "dark" });
  });

  it("reports no user when signed out", () => {
    expect(run(null)).toEqual({ signedIn: false, theme: "device" });
  });
});
