# Magpie

Private, self-hosted save-anything app. SvelteKit 3, Drizzle (1.0 RC) on Postgres, Better Auth (passkeys only), graphile-worker, RustFS for storage.

## Commands

- `pnpm lint`, `pnpm check`, `pnpm test` (unit), `pnpm test:e2e` (Playwright). Everything goes through Vite+ (`vp`).
- `mise run up` starts Postgres and RustFS in Docker. `mise run dev` does that and starts the dev server.
- Lint config lives in the `lint` key of `vite.config.ts`, not a `.oxlintrc.json`.

## Conventions

- Styling: Svelte scoped `<style>` blocks. No Tailwind. Shared design tokens are CSS variables in `src/app.css`. Use them rather than hardcoding colors and spacing.
- Forms: sveltekit-superforms with valibot schemas.
- Tests: use `describe` and `it`, never `test` (enforced by lint, except in `e2e/`). Prefer unit tests; e2e tests are expensive, so keep them for flows that need a browser.
- Unit test databases come from `createTestDb()` in `src/lib/server/db/test-helpers.ts`, which migrates once and loads a snapshot per test. e2e runs the app against a PGlite socket server (`e2e/pglite-server.ts`).
- All new code must have unit tests, including server routes, job tasks and the worker wiring. A PR without tests for its new code is not done.
- Do not comment code that explains itself.
- Users are not limited to one. Sign-in is passkey only; there are no emails or passwords.
- Look: inspired by the Web 2.0 era and Blender's UI, not a copy of Facebook or any other site. Dark, dense, discreet and professional: small type, subtle gradient title bars, thin borders, 3px radius, one warm accent color. Keep it unique. All of this is expressed through the tokens in `src/app.css`, so change the tokens rather than individual components.

## Actions and shortcuts

- Every user action is registered in the shared registry (`src/lib/actions/registry.ts`), never bound with ad hoc `keydown` listeners. Shortcuts, buttons and the future command palette all read from it. Register page-scoped actions with `useActions` from `use-actions.svelte.ts`.
- Every arrow binding needs a vim equivalent. Use `arrowAndVim` for the pairs. Arrow keys are broken on one of Sam's Macs.
- `?` lists the currently registered actions, so give each a clear `label`.
