export type RegistrationContext = { name: string; invite?: string };

export function encodeContext(context: RegistrationContext) {
  return JSON.stringify(context);
}
