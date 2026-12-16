# Magpie

A private, self-hosted save-anything app (MyMind alternative).

## Stack

SvelteKit with Svelte scoped styles, Drizzle (1.0 RC) on plain Postgres (search via built-in full-text and pg_trgm for now), RustFS for S3 storage, graphile-worker for jobs, Vitest, Playwright. Versions via mise, packages via pnpm.

## Dev

```
mise install && pnpm install
mise run up
cp .env.example .env
mise run dev
pnpm lint && pnpm check && pnpm test
```

Needs `BETTER_AUTH_SECRET`, `ORIGIN` and `PASSKEY_RP_ID` (see `.env.example`); for Tailscale use your tailnet hostname as the RP ID. Set `PW_CHROMIUM` to a Chromium path if Playwright's own browser isn't installed.

## Storage

`src/lib/server/storage` exposes `getStorage()` with `put`, `get` (web stream, `null` when missing) and `delete`. It talks to RustFS via the S3 API using `S3_ENDPOINT`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` and `S3_BUCKET`, and creates the bucket on first use. It throws if a variable is unset; `mise` loads `.env` into the environment. Unit tests use `createMemoryStorage()` and need no Docker. To check against a real RustFS, run `mise run up` and then `S3_INTEGRATION=1 pnpm test`.
