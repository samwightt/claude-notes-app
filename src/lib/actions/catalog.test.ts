import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { actionCatalog, scopeLabels, scopeOf } from "./catalog";
import { arrowAndVim, layers } from "./keys";
import * as registryModule from "./registry";

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(svelte|ts)$/.test(name) && !/\.test\./.test(name) ? [path] : [];
  });
}

const arrowKeys: Record<string, string[]> = {
  "arrowAndVim.left": ["ArrowLeft", "h"],
  "arrowAndVim.right": ["ArrowRight", "l"],
  "arrowAndVim.up": ["ArrowUp", "k"],
  "arrowAndVim.down": ["ArrowDown", "j"],
  "shiftArrowAndVim.left": ["Shift+ArrowLeft", "H"],
  "shiftArrowAndVim.right": ["Shift+ArrowRight", "L"],
};

type Declared = { keys: string[]; layer: string };

const declared = new Map<string, Declared>();
for (const file of sourceFiles("src")) {
  if (/\/actions\/(catalog|registry|use-actions|overrides|hints)/.test(file)) continue;
  const text = readFileSync(file, "utf8");
  if (!/useActions\(|useCapturePanel\(|registry\.register\(/.test(text)) continue;
  const starts = [...text.matchAll(/\bid: "([a-z][a-z0-9.-]*)",?\s*(?:\n\s*)?label:/g)];
  starts.forEach((match, index) => {
    const chunk = text.slice(match.index, starts[index + 1]?.index ?? text.length);
    const keys = chunk.match(/keys: ((?:shiftArrow|arrow)AndVim\.\w+|\[[^\]]*\])/)![1];
    declared.set(match[1], {
      keys: arrowKeys[keys] ?? (JSON.parse(keys.replace(/,\s*]/, "]")) as string[]),
      layer: chunk.match(/layer: "(\w+)"/)?.[1] ?? "page",
    });
  });
}
const registeredIds = new Set(declared.keys());

describe("action catalog", () => {
  const ids = actionCatalog.map((action) => action.id);

  it("has one entry per id", () => {
    expect(ids.length).toBe(new Set(ids).size);
  });

  it("labels the scope of every action, so none falls back to General", () => {
    const prefixes = new Set(ids.map((id) => id.split(".")[0]));
    expect([...prefixes].filter((prefix) => !(prefix in scopeLabels))).toEqual([]);
    expect(ids.filter((id) => scopeOf(id) === "General")).toEqual([]);
    expect(Object.keys(scopeLabels).filter((prefix) => !prefixes.has(prefix))).toEqual([]);
  });

  it("lists every action that components register", () => {
    expect(registeredIds.size).toBeGreaterThan(50);
    expect([...registeredIds].filter((id) => !ids.includes(id))).toEqual([]);
  });

  it("has no entries for actions that no longer exist", () => {
    expect(ids.filter((id) => !registeredIds.has(id))).toEqual([]);
  });

  it("matches the default keys and layer each component declares", () => {
    const mismatches = actionCatalog
      .filter((action) => declared.has(action.id))
      .filter((action) => {
        const real = declared.get(action.id)!;
        return (
          JSON.stringify(real.keys) !== JSON.stringify(action.keys) ||
          real.layer !== (action.layer ?? "page")
        );
      })
      .map((action) => action.id);
    expect(mismatches).toEqual([]);
  });

  it("uses known layers and pairs arrow keys with their vim keys", () => {
    const pairs = [
      ["ArrowLeft", "h"],
      ["ArrowRight", "l"],
      ["ArrowUp", "k"],
      ["ArrowDown", "j"],
      ["Shift+ArrowLeft", "H"],
      ["Shift+ArrowRight", "L"],
    ];
    const problems = actionCatalog.flatMap((action) => [
      ...(action.layer && !layers.includes(action.layer) ? [`${action.id}: layer`] : []),
      ...pairs
        .filter(([arrow, vim]) => action.keys.includes(arrow) && !action.keys.includes(vim))
        .map(([arrow]) => `${action.id}: ${arrow} without its vim key`),
    ]);
    expect(problems).toEqual([]);
  });

  it("shares one owner for the key pairs and layers, without importing the registry", () => {
    expect(registryModule.arrowAndVim).toBe(arrowAndVim);
    expect(registryModule.layers).toBe(layers);
    for (const file of ["src/lib/actions/catalog.ts", "src/lib/actions/keys.ts"]) {
      expect(readFileSync(file, "utf8")).not.toMatch(/from "\.\/registry/);
    }
  });
});
