import { describe, expect, it, vi } from "vite-plus/test";
import { signOutAndLeave, type SignOutDeps } from "./sign-out";

describe("signOutAndLeave", () => {
  it("signs out then goes to the sign-in page with fresh data", async () => {
    const order: string[] = [];
    const signOut = vi.fn<SignOutDeps["signOut"]>(async () => {
      order.push("signOut");
      return {};
    });
    const navigate = vi.fn<SignOutDeps["navigate"]>(() => order.push("navigate"));
    expect(await signOutAndLeave({ signOut, navigate })).toEqual({ ok: true });
    expect(order).toEqual(["signOut", "navigate"]);
    expect(navigate).toHaveBeenCalledWith("/login", { invalidateAll: true });
  });

  it("stays put and reports the message when sign out fails", async () => {
    const navigate = vi.fn<SignOutDeps["navigate"]>();
    const result = await signOutAndLeave({
      signOut: async () => ({ error: { message: "Nope" } }),
      navigate,
    });
    expect(result).toEqual({ ok: false, message: "Nope" });
    expect(navigate).not.toHaveBeenCalled();
  });

  it("falls back to a generic message", async () => {
    const result = await signOutAndLeave({
      signOut: async () => ({ error: {} }),
      navigate: vi.fn<SignOutDeps["navigate"]>(),
    });
    expect(result).toEqual({ ok: false, message: "Could not sign out." });
  });

  it("reports a failure when sign out throws", async () => {
    const navigate = vi.fn<SignOutDeps["navigate"]>();
    const result = await signOutAndLeave({
      signOut: async () => {
        throw new Error("offline");
      },
      navigate,
    });
    expect(result).toEqual({ ok: false, message: "Could not sign out." });
    expect(navigate).not.toHaveBeenCalled();
  });
});
