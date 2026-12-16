import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";

function svelteFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory()
      ? svelteFiles(path)
      : path.endsWith(".svelte")
        ? [path]
        : [];
  });
}

describe("type size tokens", () => {
  it("leaves no hardcoded font sizes in components", () => {
    const offenders = svelteFiles("src").filter((file) =>
      /font-size:\s*[\d.]+(px|rem|em)/.test(readFileSync(file, "utf8")),
    );
    expect(offenders).toEqual([]);
  });
});
