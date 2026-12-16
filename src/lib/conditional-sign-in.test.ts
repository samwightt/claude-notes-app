import { describe, expect, it, vi } from "vite-plus/test";
import { startConditionalSignIn } from "./conditional-sign-in";

function client(result: { error?: unknown } | null) {
  const passkey = vi.fn<() => Promise<{ error?: unknown } | null>>().mockResolvedValue(result);
  return { passkey, client: { signIn: { passkey } } };
}

describe("startConditionalSignIn", () => {
  it("does nothing when conditional mediation is unavailable", async () => {
    const { passkey, client: c } = client({});
    const onSuccess = vi.fn<() => void>();
    expect(await startConditionalSignIn(c, onSuccess, async () => false)).toBe(false);
    expect(passkey).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it("requests autofill and calls onSuccess after a successful sign-in", async () => {
    const { passkey, client: c } = client({});
    const onSuccess = vi.fn<() => void>();
    expect(await startConditionalSignIn(c, onSuccess, async () => true)).toBe(true);
    expect(passkey).toHaveBeenCalledWith({ autoFill: true });
    expect(onSuccess).toHaveBeenCalledOnce();
  });

  it("does not call onSuccess when the ceremony errors or is aborted", async () => {
    const onSuccess = vi.fn<() => void>();
    await startConditionalSignIn(
      client({ error: { message: "x" } }).client,
      onSuccess,
      async () => true,
    );
    await startConditionalSignIn(client(null).client, onSuccess, async () => true);
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it("is unavailable by default in Node, where there is no WebAuthn", async () => {
    const { passkey, client: c } = client({});
    expect(await startConditionalSignIn(c, vi.fn<() => void>())).toBe(false);
    expect(passkey).not.toHaveBeenCalled();
  });
});
