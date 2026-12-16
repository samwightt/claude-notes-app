import { describe, expect, it, vi } from "vite-plus/test";
import { reportSave } from "./save-result.js";

describe("reportSave", () => {
  const toasts = () => ({
    success: vi.fn<(m: string) => void>(),
    error: vi.fn<(m: string) => void>(),
  });

  it("shows the success message and returns true", () => {
    const t = toasts();
    expect(reportSave({ ok: true, message: "Saved" }, t)).toBe(true);
    expect(t.success).toHaveBeenCalledWith("Saved");
    expect(t.error).not.toHaveBeenCalled();
  });

  it("shows the error and returns false", () => {
    const t = toasts();
    expect(reportSave({ ok: false, error: "Nope" }, t)).toBe(false);
    expect(t.error).toHaveBeenCalledWith("Nope");
    expect(t.success).not.toHaveBeenCalled();
  });
});
