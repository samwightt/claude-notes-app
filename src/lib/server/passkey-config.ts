export function passkeyOptions(rpID: string) {
  return {
    rpID,
    rpName: "Magpie",
    authenticatorSelection: {
      residentKey: "required" as const,
      userVerification: "preferred" as const,
    },
  };
}
