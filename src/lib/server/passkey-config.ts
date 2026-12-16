export function passkeyOptions(rpID: string) {
  return {
    rpID,
    rpName: "Magpie",
    authenticatorSelection: {
      residentKey: "required" as const,
      userVerification: "required" as const,
    },
  };
}
