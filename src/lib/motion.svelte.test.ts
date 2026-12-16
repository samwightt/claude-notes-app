import { cdp } from "vite-plus/test/browser";
import { afterEach, describe, expect, it } from "vite-plus/test";
import "../app.css";
import { cssDuration, motionFade, motionFly } from "./motion.js";

const emulateReducedMotion = (value: "reduce" | "no-preference") =>
  cdp().send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value }],
  });

afterEach(() => emulateReducedMotion("no-preference"));

describe("motion tokens", () => {
  it("resolve to short durations by default", () => {
    expect(cssDuration("--duration-fast")).toBe(100);
    expect(cssDuration("--duration-base")).toBe(160);
    expect(cssDuration("--duration-base")).toBeLessThanOrEqual(200);
  });

  it("resolve to 0 under prefers-reduced-motion", async () => {
    await emulateReducedMotion("reduce");
    expect(cssDuration("--duration-fast")).toBe(0);
    expect(cssDuration("--duration-base")).toBe(0);
  });

  it("reads seconds and unknown tokens", () => {
    const el = document.createElement("div");
    el.style.setProperty("--t", "0.2s");
    document.body.append(el);
    expect(cssDuration("--t", el)).toBe(200);
    expect(cssDuration("--missing")).toBe(0);
    el.remove();
  });

  it("drive the svelte transitions", async () => {
    const el = document.createElement("div");
    expect(motionFade(el).duration).toBe(160);
    expect(motionFly(el).duration).toBe(160);
    await emulateReducedMotion("reduce");
    expect(motionFade(el).duration).toBe(0);
    expect(motionFly(el).duration).toBe(0);
  });
});
