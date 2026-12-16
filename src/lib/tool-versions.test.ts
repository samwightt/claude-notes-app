import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const pkg = JSON.parse(read("package.json"));
const mise = read(".mise.toml");
const ci = read(".github/workflows/ci.yml");

const miseTool = (name: string) => mise.match(new RegExp(`^${name} = "([^"]+)"`, "m"))?.[1];

describe("tool versions", () => {
  it("pins pnpm in package.json to the version mise installs", () => {
    expect(miseTool("pnpm")).toMatch(/^\d+\.\d+\.\d+$/);
    expect(pkg.packageManager).toBe(`pnpm@${miseTool("pnpm")}`);
  });

  it("restricts engines.node to the Node major mise installs", () => {
    const major = miseTool("node");
    expect(major).toMatch(/^\d+$/);
    expect(pkg.engines.node).toBe(`>=${major} <${Number(major) + 1}`);
  });

  it("uses mise in every CI job that runs pnpm and hard-codes no tool versions", () => {
    const jobs = ci
      .split(/^jobs:$/m)[1]
      .split(/^ {2}(?=[\w-]+:$)/m)
      .slice(1);
    expect(jobs.length).toBeGreaterThan(1);
    for (const job of jobs.filter((job) => /\bpnpm\b/.test(job))) {
      expect(job).toContain("jdx/mise-action");
    }
    expect(ci).not.toMatch(/setup-node|pnpm\/action-setup|node-version/);
  });

  it("matches the Playwright container tag to the pinned @playwright/test", () => {
    const pinned = pkg.devDependencies["@playwright/test"];
    expect(pinned).toMatch(/^\d+\.\d+\.\d+$/);
    expect(ci).toContain(`mcr.microsoft.com/playwright:v${pinned}-`);
    expect(ci).not.toMatch(/playwright:v(?!\d)/);
  });

  it("keeps better-auth packages on one version range and drops the deprecated CLI", () => {
    const deps = pkg.dependencies;
    expect(deps["@better-auth/passkey"]).toBe(deps["better-auth"]);
    expect(pkg.devDependencies["@better-auth/cli"]).toBeUndefined();
  });
});
