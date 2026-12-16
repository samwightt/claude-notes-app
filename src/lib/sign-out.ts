export type SignOutDeps = {
  signOut: () => Promise<{ error?: { message?: string } | null } | null | undefined>;
  navigate: (path: string, options?: { invalidateAll: boolean }) => unknown;
};

export async function signOutAndLeave({ signOut, navigate }: SignOutDeps) {
  let result;
  try {
    result = await signOut();
  } catch {
    return { ok: false as const, message: "Could not sign out." };
  }
  if (result?.error)
    return { ok: false as const, message: result.error.message ?? "Could not sign out." };
  await navigate("/login", { invalidateAll: true });
  return { ok: true as const };
}
