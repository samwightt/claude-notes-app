import adapter from "@sveltejs/adapter-node";
import { sveltekit } from "@sveltejs/kit/vite";
import { defineConfig } from "vite-plus";

export default defineConfig({
  lint: {
    plugins: ["typescript", "unicorn", "oxc", "import", "vitest"],
    categories: { correctness: "error" },
    rules: {
      "vitest/consistent-test-it": ["error", { fn: "it", withinDescribe: "it" }],
    },
    ignorePatterns: [".svelte-kit", "build", "drizzle"],
    overrides: [{ files: ["e2e/**"], rules: { "vitest/consistent-test-it": "off" } }],
  },
  test: { include: ["src/**/*.test.ts"], testTimeout: 30_000 },
  resolve: process.env.VITEST ? { conditions: ["browser"] } : undefined,
  plugins: [
    sveltekit({
      compilerOptions: {
        runes: ({ filename }) =>
          filename.split(/[/\\]/).includes("node_modules") ? undefined : true,
      },
      adapter: adapter(),
    }),
  ],
});
