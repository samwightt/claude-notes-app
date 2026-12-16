import * as v from "valibot";

export const BOARD_VIEWS = ["grid", "table"] as const;
export type BoardView = (typeof BOARD_VIEWS)[number];

export const DEFAULT_BOARD_VIEW: BoardView = "grid";

export const BOARD_VIEW_LABELS: Record<BoardView, string> = {
  grid: "Grid",
  table: "Table",
};

export const boardViewSchema = v.object({
  view: v.picklist(BOARD_VIEWS, "Choose Grid or Table"),
});

export function parseBoardView(value: unknown): BoardView {
  return BOARD_VIEWS.find((view) => view === value) ?? DEFAULT_BOARD_VIEW;
}

export function nextBoardView(view: BoardView): BoardView {
  return BOARD_VIEWS[(BOARD_VIEWS.indexOf(view) + 1) % BOARD_VIEWS.length];
}
