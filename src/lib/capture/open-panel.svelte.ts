export type PanelId = "link" | "note";

export const openPanel = $state<{ current: PanelId | null }>({ current: null });
