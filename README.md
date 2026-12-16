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
