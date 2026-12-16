import { readFileSync } from "node:fs";
import { build } from "esbuild";

const { dependencies } = JSON.parse(readFileSync("package.json", "utf8"));

await build({
  entryPoints: {
    worker: "src/worker.ts",
    migrate: "scripts/migrate.ts",
    "import-mymind": "scripts/import-mymind.ts",
  },
  outdir: "dist",
  outExtension: { ".js": ".mjs" },
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  external: Object.keys(dependencies).flatMap((name) => [name, `${name}/*`]),
  logLevel: "info",
});
