import { describe, expect, it } from "vite-plus/test";
import { encodeContext, withoutInvite } from "./auth-context";

describe("withoutInvite", () => {
  it("drops the invite parameter and keeps the rest", () => {
    expect(withoutInvite(new URL("http://x/setup?invite=abc"))).toBe("/setup");
    expect(withoutInvite(new URL("http://x/setup?a=1&invite=abc#h"))).toBe("/setup?a=1#h");
  });

  it("returns null when there is nothing to remove", () => {
    expect(withoutInvite(new URL("http://x/setup"))).toBeNull();
  });
});

describe("encodeContext", () => {
  it("carries only the name", () => {
    expect(encodeContext({ name: "A" })).toBe('{"name":"A"}');
  });
});
