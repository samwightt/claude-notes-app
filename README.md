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

## Uploads

`POST /api/upload` takes multipart `file` (PNG, JPEG, GIF, WebP or AVIF, detected from content) and optional `lastModified` (ms) and returns `{ id }`. Signed-out requests get 401. The request must carry a `Content-Length` header (chunked uploads get 411), so the size can be checked before the body is read; a declared length over `UPLOAD_MAX_BYTES` plus 64 KiB of multipart overhead gets 413. A missing, empty or non-numeric `lastModified` is ignored. `UPLOAD_MAX_BYTES` (default 50 MiB) caps the file; set `BODY_SIZE_LIMIT` slightly above it, since adapter-node defaults to 512K and would reject normal photos. If a reverse proxy streams request bodies without buffering (for example nginx with `proxy_request_buffering off`), it forwards chunked requests and uploads will fail with 411.

## Duplicates

Every image gets a SHA-256 of the original at upload and a 64-bit difference hash (dHash) from the `hash-image` worker job. Duplicates are never blocked: `POST /api/upload` always creates the item and returns `{ id, exactDuplicates }`, the ids of earlier items with identical bytes. `GET /api/items/:id/duplicates` returns `{ exact, near }`, where near matches are within `DUPLICATE_MAX_DISTANCE` bits (default 6 of 64, integer 0 to 64), closest first. The worker queues hashing for any existing images that lack hashes each time it starts.
