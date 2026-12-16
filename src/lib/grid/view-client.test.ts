import { describe, expect, it, vi } from "vite-plus/test";
import { saveBoardView } from "./view-client";

describe("saveBoardView", () => {
  it("puts the view as JSON and reports success", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => new Response(null, { status: 204 }));
    expect(await saveBoardView("table", fetcher)).toBe(true);
    expect(fetcher).toHaveBeenCalledWith(
      "/api/settings/board-view",
      expect.objectContaining({ method: "PUT", body: '{"view":"table"}' }),
    );
  });

  it("reports failure for an error response and for a network error", async () => {
    expect(await saveBoardView("grid", async () => new Response(null, { status: 500 }))).toBe(
      false,
    );
    expect(
      await saveBoardView("grid", async () => {
        throw new Error("offline");
      }),
    ).toBe(false);
  });
});
