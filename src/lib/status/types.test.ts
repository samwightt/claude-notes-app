import { describe, expect, it } from "vite-plus/test";
import { retryKindLabels, retryKinds } from "./types";

describe("retry kinds", () => {
  it("has a label for every kind the retry action accepts", () => {
    expect(Object.keys(retryKindLabels).sort()).toEqual([...retryKinds].sort());
  });
});
