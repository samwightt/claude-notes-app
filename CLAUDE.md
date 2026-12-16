# Magpie

Private, self-hosted save-anything app. SvelteKit 3, Drizzle (1.0 RC) on Postgres, Better Auth (passkeys only), graphile-worker, RustFS for storage.

## Ownership

This is the agents' codebase too. You own its quality and are expected to clean up as you go, so drive-by refactors are the norm: small, related improvements in the files you touch, kept easy to review.

Before writing something new, search for existing helpers, components and utilities, and reuse or extend them instead of duplicating.

## Commands

- `pnpm fmt` (formatter; CI runs `pnpm fmt --check`), `pnpm lint`, `pnpm check`, `pnpm test` (unit), `pnpm test:e2e` (Playwright). Everything goes through Vite+ (`vp`).
- `mise run up` starts Postgres and RustFS in Docker. `mise run dev` does that and starts the dev server.
- Lint config lives in the `lint` key of `vite.config.ts`, not a `.oxlintrc.json`.

## Conventions

- Styling: Svelte scoped `<style>` blocks. No Tailwind. Shared design tokens are CSS variables in `src/app.css`. Use them rather than hardcoding colors and spacing.
- Forms: sveltekit-superforms with valibot schemas.
- Unit test databases come from `createTestDb()` in `src/lib/server/db/test-helpers.ts`, which migrates once and loads a snapshot per test. e2e runs the app against a PGlite socket server (`e2e/pglite-server.ts`).
- All new code must have unit tests, including server routes, job tasks and the worker wiring. A PR without tests for its new code is not done.
- Environment variables: read them only through `getConfig()` in `src/lib/server/config.ts`, never `process.env`. Add new variables to its valibot schema, `.env.example` and `testEnv` in `src/lib/server/test-env.ts`; tests call `stubConfigEnv()`.
- Do not comment code that explains itself.
- The library is per-user. Every user-content table (`items`, `tags`, and any new one) has a `userId` column (not null, references `user.id`, cascade delete), and tag names are unique per user. Never query those tables directly from routes, jobs or serving code. Go through `library(db, userId)` in `src/lib/server/library`, which scopes every read and write to that user (`items.find`, `items.list`, `items.insert`, `tags.list`, `tags.insert`). Add a method there when you need a new query, or use `owned()` for the owner condition in custom queries. Code that must query the tables itself, like `groups.ts`, has to filter every query by `userId` and test cross-user access. Take `userId` from `locals.user.id`, and pass it in background job payloads so the worker scopes by it too. A new table needs `userId`, scoped helpers on `library`, and a test that one user cannot read another's rows.
- All authorization rules live in `src/lib/server/authz.ts` (`authz(db).canView/canEdit/canDelete`, `requireUser`, `gate`, `canSignUp`, `isPublicPath`). Nothing else checks ownership, roles or sign-in inline: routes call `requireUser(locals.user)` and the rules there. Sharing will arrive as a grants table read inside `authz.ts`, so keep callers going through it. Data scoping stays in `library(db, userId)`, and that scoping alone decides whether a user may act on an item: load it through the library and 404 when it is missing, rather than calling `authz` on a row that was already filtered to the owner. Every new rule needs allowed-owner, denied-other-user and denied-unauthenticated tests, and every new route needs a denial test.
- Users are not limited to one. Sign-in is passkey only; there are no emails or passwords.
- Look: inspired by the Web 2.0 era and Blender's UI, not a copy of Facebook or any other site. Dark, dense, discreet and professional: small type, subtle gradient title bars, thin borders, 3px radius, one warm accent color. Keep it unique. All of this is expressed through the tokens in `src/app.css`, so change the tokens rather than individual components.

## Testing

Follows Svelte's recommendations (`sv add vitest`): Vitest for unit and component tests, Playwright for e2e. All new code needs unit tests; no PR merges without them.

- Server and plain logic: `*.test.ts` in `src/`, runs in Node (the `server` project). Code that uses runes is tested in `*.svelte.test.ts` instead, which runs in the browser project below.
- Components: `*.svelte.test.ts`, rendered in real headless Chromium with `vitest-browser-svelte` (the `client` project, Vitest browser mode, no jsdom). Query with `page.getByRole(...)` and assert with `await expect.element(...)`. Example: `src/lib/actions/ShortcutHelp.svelte.test.ts`. Don't put server code in these files; they run in the browser. If the logic matters more than the markup, extract it and test it as plain code instead.
- Database: use `createTestDb()` (PGlite) in `*.test.ts`. Never mock the database.
- e2e: Playwright in `e2e/`, only for flows that need the whole app (passkeys, navigation). They are expensive, so prefer a unit or component test.
- Tests cover the behavior of code. Don't write tests that assert the contents of config files such as compose, CI workflows or `mise.toml`. "All new code needs unit tests" means application code.
- Use `describe` and `it`, never `test` (enforced by lint, except in `e2e/`). Every test must contain an assertion (`requireAssertions` is on).
- `pnpm test` runs both projects. Locally Chromium comes from Playwright (`pnpm exec playwright install chromium`, or set `PW_CHROMIUM` to an existing binary).

## Actions and shortcuts

- Every user action is registered in the shared registry (`src/lib/actions/registry.ts`), never bound with ad hoc `keydown` listeners. Shortcuts, buttons and the future command palette all read from it. Register page-scoped actions with `useActions` from `use-actions.svelte.ts`.
- Every arrow binding needs a vim equivalent. Use `arrowAndVim` for the pairs.
- `?` lists the currently registered actions, so give each a clear `label`.
