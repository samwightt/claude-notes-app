import type { BoardView } from "./board-view";

export async function saveBoardView(view: BoardView, fetcher: typeof fetch = fetch) {
  try {
    const response = await fetcher("/api/settings/board-view", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ view }),
    });
    return response.ok;
  } catch {
    return false;
  }
}
