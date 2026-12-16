# notes-app

Working name. A private, self-hosted save-anything app (MyMind alternative).

## Stack
SvelteKit + Tailwind, Drizzle (1.0 RC) on ParadeDB, RustFS for S3 storage, graphile-worker for jobs, oxlint, Playwright. Versions via mise, packages via pnpm.

## Dev
```
mise install && pnpm install
docker compose up -d
cp .env.example .env
pnpm dev
pnpm lint && pnpm check && pnpm test
```
Set `PW_CHROMIUM` to a Chromium path if Playwright's own browser isn't installed.
