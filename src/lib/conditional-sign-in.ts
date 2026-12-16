export interface PasskeySignIn {
  signIn: {
    passkey(opts: { autoFill: boolean }): Promise<{ error?: unknown } | null | undefined>;
  };
}

export async function startConditionalSignIn(
  client: PasskeySignIn,
  onSuccess: () => void | Promise<void>,
  isAvailable: () => Promise<boolean> = async () =>
    typeof PublicKeyCredential !== "undefined" &&
    (await PublicKeyCredential.isConditionalMediationAvailable?.()) === true,
) {
  if (!(await isAvailable())) return false;
  const res = await client.signIn.passkey({ autoFill: true });
  if (res && !res.error) await onSuccess();
  return true;
}
