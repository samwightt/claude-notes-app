import { fade, fly, type FadeParams, type FlyParams } from "svelte/transition";

export function cssDuration(name: string, element: Element = document.documentElement) {
  const value = getComputedStyle(element).getPropertyValue(name).trim();
  const amount = parseFloat(value);
  if (Number.isNaN(amount)) return 0;
  return value.endsWith("ms") ? amount : amount * 1000;
}

const duration = () => cssDuration("--duration-base");

export const motionFade = (node: Element, params: FadeParams = {}) =>
  fade(node, { duration: duration(), ...params });

export const motionFly = (node: Element, params: FlyParams = {}) =>
  fly(node, { y: 8, duration: duration(), ...params });
