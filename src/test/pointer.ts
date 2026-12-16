import { cdp } from "vite-plus/test/browser";

export async function emulatePointer(pointer: "fine" | "coarse") {
  await cdp().send("Emulation.setTouchEmulationEnabled", {
    enabled: pointer === "coarse",
    maxTouchPoints: 1,
  });
}

export function touchTarget() {
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--touch-target"));
}
