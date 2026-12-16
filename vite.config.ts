import adapter from "@sveltejs/adapter-node";
import { sveltekit } from "@sveltejs/kit/vite";
import { defineConfig } from "vite-plus";
import { stubAppRequests, takeUnexpectedRequests } from "./src/test/browser-commands";
import { playwright } from "vite-plus/test/browser-playwright";

export default defineConfig({
  fmt: {
    ignorePatterns: [".svelte-kit", "build", "drizzle", "pnpm-lock.yaml"],
  },
  lint: {
    plugins: ["typescript", "unicorn", "oxc", "import", "vitest"],
    categories: { correctness: "error" },
    rules: {
      "typescript/no-explicit-any": "error",
      "vitest/consistent-test-it": ["error", { fn: "it", withinDescribe: "it" }],
    },
    ignorePatterns: [".svelte-kit", "build", "drizzle"],
    overrides: [{ files: ["e2e/**"], rules: { "vitest/consistent-test-it": "off" } }],
  },
  test: {
    expect: { requireAssertions: true },
    projects: [
      {
        extends: true,
        test: {
          name: "server",
          environment: "node",
          testTimeout: 30_000,
          globalSetup: ["src/lib/server/db/global-setup.ts"],
          setupFiles: ["src/lib/server/db/test-setup.ts"],
          include: ["src/**/*.test.ts"],
          exclude: ["src/**/*.svelte.test.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "client",
          testTimeout: 30_000,
          setupFiles: ["src/test/client-setup.ts"],
          include: ["src/**/*.svelte.test.ts"],
          exclude: ["src/lib/server/**"],
          browser: {
            enabled: true,
            commands: { stubAppRequests, takeUnexpectedRequests },
            headless: true,
            provider: playwright({ launchOptions: { executablePath: process.env.PW_CHROMIUM } }),
            instances: [{ browser: "chromium" }],
          },
        },
      },
    ],
  },
  plugins: [
    sveltekit({
      compilerOptions: {
        runes: ({ filename }) =>
          filename.split(/[/\\]/).includes("node_modules") ? undefined : true,
      },
      adapter: adapter(),
      csp: {
        mode: "auto",
        directives: {
          "default-src": ["self"],
          "script-src": ["self"],
          "style-src": ["self"],
          "style-src-attr": ["unsafe-inline"],
          // Svelte server-renders this handler on images with onload/onerror to replay early events.
          "script-src-attr": [
            "unsafe-hashes",
            "sha256-7dQwUgLau1NFCCGjfn9FsYptB6ZtWxJin6VohGIu20I=",
          ],
          "img-src": ["self", "data:", "blob:"],
          "font-src": ["self", "data:"],
          "connect-src": ["self"],
          "manifest-src": ["self"],
          "object-src": ["none"],
          "base-uri": ["self"],
          "form-action": ["self"],
          "frame-ancestors": ["none"],
        },
      },
    }),
  ],
});
