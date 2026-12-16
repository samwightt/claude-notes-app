import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { actionCatalog } from "./catalog";
import { layers } from "./registry";

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(svelte|ts)$/.test(name) && !/\.test\./.test(name) ? [path] : [];
  });
}

const registeredIds = new Set(
  sourceFiles("src")
    .filter((file) => !/\/actions\/(catalog|registry|use-actions|overrides|hints)/.test(file))
    .map((file) => ({ file, text: readFileSync(file, "utf8") }))
    .filter(({ text }) => /useActions\(|registry\.register\(/.test(text))
    .flatMap(({ text }) => [...text.matchAll(/\bid: "([a-z][a-z0-9.-]*)",\s*\n\s*label:/g)])
    .map((match) => match[1]),
);

describe("action catalog", () => {
  const ids = actionCatalog.map((action) => action.id);

  it("has one entry per id", () => {
    expect(ids.length).toBe(new Set(ids).size);
  });

  it("lists every action that components register", () => {
    expect(registeredIds.size).toBeGreaterThan(40);
    expect([...registeredIds].filter((id) => !ids.includes(id))).toEqual([]);
  });

  it("has no entries for actions that no longer exist", () => {
    expect(ids.filter((id) => !registeredIds.has(id))).toEqual([]);
  });

  it("uses known layers and pairs arrow keys with their vim keys", () => {
    const pairs = [
      ["ArrowLeft", "h"],
      ["ArrowRight", "l"],
      ["ArrowUp", "k"],
      ["ArrowDown", "j"],
    ];
    const problems = actionCatalog.flatMap((action) => [
      ...(action.layer && !layers.includes(action.layer) ? [`${action.id}: layer`] : []),
      ...pairs
        .filter(([arrow, vim]) => action.keys.includes(arrow) && !action.keys.includes(vim))
        .map(([arrow]) => `${action.id}: ${arrow} without its vim key`),
    ]);
    expect(problems).toEqual([]);
  });
});
