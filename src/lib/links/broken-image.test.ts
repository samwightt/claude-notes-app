import { describe, expect, it, vi } from "vite-plus/test";
import { onBroken } from "./broken-image";

const image = (complete: boolean, naturalWidth: number) =>
  ({ complete, naturalWidth }) as HTMLImageElement;

describe("onBroken", () => {
  it("reports an image that already failed before hydration", () => {
    const callback = vi.fn<() => void>();
    onBroken(callback)(image(true, 0));
    expect(callback).toHaveBeenCalledOnce();
  });

  it("ignores an image that loaded", () => {
    const callback = vi.fn<() => void>();
    onBroken(callback)(image(true, 40));
    expect(callback).not.toHaveBeenCalled();
  });

  it("ignores an image that is still loading", () => {
    const callback = vi.fn<() => void>();
    onBroken(callback)(image(false, 0));
    expect(callback).not.toHaveBeenCalled();
  });
});
