import { describe, expect, it } from "vite-plus/test";
import { load } from "./+layout.server";

const run = (user: unknown) => load({ locals: { user } } as never);

describe("root layout load", () => {
  it("reports a signed-in user", () => {
    expect(run({ id: "u" })).toEqual({ signedIn: true });
  });

  it("reports no user when signed out", () => {
    expect(run(null)).toEqual({ signedIn: false });
  });
});
