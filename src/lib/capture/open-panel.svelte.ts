export type PanelId = "link" | "note";

export const openPanel = $state<{ current: PanelId | null; dirty: boolean }>({
  current: null,
  dirty: false,
});
