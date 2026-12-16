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

## Services

`compose.yaml` runs Postgres and RustFS. Ports are published on `127.0.0.1` only, credentials come from `.env` (compose refuses to start if one is missing), and `mise run up` waits for both healthchecks. `DATABASE_URL` repeats the Postgres credentials, so change them in both places. Postgres only reads `POSTGRES_*` when it first creates the volume, so on an existing install change the password with `ALTER USER` or recreate the `pgdata` volume (which loses its data). The `.env.example` values are for local dev only; pick real secrets anywhere the machine is reachable.

To bump a pinned image, edit the tag in `compose.yaml` (`postgres` to a new minor, `rustfs/rustfs` to a new release), run `mise run up` and `pnpm test`, and read the changelog first. A Postgres major upgrade needs a dump and restore, not just a tag change. The RustFS healthcheck tries `curl` then `wget` inside the image, so recheck it when bumping.

## Storage

`src/lib/server/storage` exposes `getStorage()` with `put`, `get` (web stream, `null` when missing) and `delete`. It talks to RustFS via the S3 API using `S3_ENDPOINT`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` and `S3_BUCKET`, and creates the bucket on first use. It throws if a variable is unset; `mise` loads `.env` into the environment. Unit tests use `createMemoryStorage()` and need no Docker. To check against a real RustFS, run `mise run up` and then `S3_INTEGRATION=1 pnpm test`.

## Uploads

`POST /api/upload` takes multipart `file` (PNG, JPEG, GIF, WebP or AVIF, detected from content) and optional `lastModified` (ms) and returns `{ id }`. Signed-out requests get 401. The request must carry a `Content-Length` header (chunked uploads get 411), so the size can be checked before the body is read; a declared length over `UPLOAD_MAX_BYTES` plus 64 KiB of multipart overhead gets 413. A missing, empty or non-numeric `lastModified` is ignored. `UPLOAD_MAX_BYTES` (default 50 MiB) caps the file; set `BODY_SIZE_LIMIT` slightly above it, since adapter-node defaults to 512K and would reject normal photos. If a reverse proxy streams request bodies without buffering (for example nginx with `proxy_request_buffering off`), it forwards chunked requests and uploads will fail with 411.
