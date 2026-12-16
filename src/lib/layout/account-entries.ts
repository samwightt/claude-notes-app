export const accountEntries = ["settings", "invites", "shortcuts", "sign-out"] as const;
export type AccountEntry = (typeof accountEntries)[number];
