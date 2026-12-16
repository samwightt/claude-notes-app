import { describe, expect, it } from "vite-plus/test";
import { keyName } from "./key-names";

describe("key names", () => {
  it("spells out arrows, Escape and Space", () => {
    expect(keyName("ArrowLeft")).toBe("←");
    expect(keyName("ArrowRight")).toBe("→");
    expect(keyName("ArrowUp")).toBe("↑");
    expect(keyName("ArrowDown")).toBe("↓");
    expect(keyName("Escape")).toBe("Esc");
    expect(keyName(" ")).toBe("Space");
  });

  it("spells shifted arrows", () => {
    expect(keyName("Shift+ArrowLeft")).toBe("Shift+←");
  });

  it("leaves other keys as they are", () => {
    expect(keyName("h")).toBe("h");
    expect(keyName("Enter")).toBe("Enter");
    expect(keyName("?")).toBe("?");
  });
});
