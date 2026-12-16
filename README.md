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

Needs `BETTER_AUTH_SECRET`, `ORIGIN` and `PASSKEY_RP_ID` (see `.env.example`); for Tailscale use your tailnet hostname as the RP ID.

### Password sign-in

Passkeys stay the primary method. A username and password can be added in settings, or chosen when creating an account, which makes local dev, e2e and agent testing simpler (no virtual authenticator). `PASSWORD_AUTH=on|off` controls it: on by default, off by default when `NODE_ENV=production`, so a production deploy stays passkey-only unless you opt in. When it is off, the password endpoints return 404, the login and setup forms and the settings section are hidden, and a password no longer counts as a sign-in method for the "last method" rule.

Hashing is Better Auth's scrypt (no custom crypto); passwords are 12 to 128 characters. Sign-in answers with one generic error and always spends a hash verification, so usernames cannot be enumerated by message or timing. Signup goes through the same first-user claim and invite checks as passkeys (the invite travels in the `X-Magpie-Invite` header). `/magpie/password/sign-in` and `/sign-up` are limited to 5 per minute per client address, and `/set` and `/remove` to 5 per 5 minutes, stored in the database (`rate_limit` table) so restarts do not reset them. The client address comes from the header named by `CLIENT_IP_HEADER` (default `x-forwarded-for` outside production, which `tailscale serve` sets; it must be set explicitly when `NODE_ENV=production`). Only a single-valued header is trusted: a forged, comma-separated chain, a missing header or an unparsable one all share one bucket per path (checked in Better Auth 1.7.30's rate limiter), which is stricter, not looser. Set `CLIENT_IP_HEADER=none` if the app can be reached without the proxy, so a client cannot choose its own bucket. Password sign-in is also throttled per username across all addresses (10 attempts per 15 minutes, then a lock of 15 minutes that doubles on repeat to one hour, answered with 429 and `Retry-After`, identically for unknown usernames; a success resets it), stored in `password_throttle`. The trade-off is that someone can lock a known username out of password sign-in for a while; passkey sign-in is unaffected. Better Auth's own email and password routes are not enabled.

A user can never remove their last sign-in method: removing the last passkey needs a password (with `PASSWORD_AUTH` on), and removing the password needs a passkey.

### Passkeys over Tailscale

`PASSKEY_RP_ID` must be the bare hostname you browse to (for example `magpie.tail1234.ts.net`, no scheme or port) and `ORIGIN` the full HTTPS URL (`https://magpie.tail1234.ts.net`); WebAuthn refuses non-HTTPS origins other than `localhost`, so use `tailscale serve`. A passkey is bound to the RP ID, so changing the hostname orphans existing passkeys. Registration requires discoverable credentials and sets no `authenticatorAttachment`, so platform, security-key and phone (hybrid, QR code) authenticators all work. The login page offers both the button and browser autofill (conditional UI); signing in from a desktop with no local passkey shows the browser's "use a phone or tablet" option. Set `PW_CHROMIUM` to a Chromium path if Playwright's own browser isn't installed.

## Deploying

See `docs/deploy.md` for the production stack (`compose.prod.yaml`, the `Dockerfile`, `tailscale serve`) and how to update it.

## Services

`compose.yaml` runs Postgres and RustFS. Ports are published on `127.0.0.1` only, credentials come from `.env` (compose refuses to start if one is missing), and `mise run up` waits for both healthchecks. `DATABASE_URL` repeats the Postgres credentials, so change them in both places. Postgres only reads `POSTGRES_*` when it first creates the volume, so on an existing install change the password with `ALTER USER` or recreate the `pgdata` volume (which loses its data). The `.env.example` values are for local dev only; pick real secrets anywhere the machine is reachable.

To bump a pinned image, edit the tag in `compose.yaml` (`postgres` to a new minor, `rustfs/rustfs` to a new release), run `mise run up` and `pnpm test`, and read the changelog first. A Postgres major upgrade needs a dump and restore, not just a tag change. The RustFS healthcheck tries `curl` then `wget` inside the image, so recheck it when bumping.

## Tool versions

`.mise.toml` is the source of truth for Node and pnpm; CI installs them with `jdx/mise-action`. `package.json` carries a matching `packageManager` and `engines.node`, and the Playwright container tag in `ci.yml` must equal the pinned `@playwright/test` version. `src/lib/tool-versions.test.ts` fails when any of these drift. To bump pnpm, change `.mise.toml` and `packageManager` together; to bump Playwright, change `@playwright/test` and the image tag together.

## Auth schema

`src/lib/server/db/auth-schema.ts` comes from Better Auth. After upgrading `better-auth` or changing plugins, run `DATABASE_URL=postgres://x@localhost/x BETTER_AUTH_SECRET=<32+ chars> ORIGIN=http://localhost:5173 PASSKEY_RP_ID=localhost pnpm auth:schema`, which runs the `auth` CLI at the installed `better-auth` version. Drop the generated `relations(...)` blocks (they are for Drizzle's v1 API) and run `pnpm fmt`; the tables should otherwise be unchanged.

## Storage

`src/lib/server/storage` exposes `getStorage()` with `put`, `get` (web stream, `null` when missing) and `delete`. It talks to RustFS via the S3 API using `S3_ENDPOINT`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` and `S3_BUCKET`, and creates the bucket on first use. Config is validated centrally; `mise` loads `.env` into the environment. Failures throw `StorageError`. Unit tests use `createMemoryStorage()` from `storage/test-helpers.ts` and need no Docker. To check against a real RustFS, run `mise run up` and then `S3_INTEGRATION=1 pnpm test`.

## OCR

`mise run up` also builds and starts a PaddleOCR service (PP-OCRv5 mobile models, CPU) from `ocr/`, on `127.0.0.1:8866`. It is a small FastAPI app: `POST /ocr` with the raw image bytes returns `{ text, lines: [{ text, confidence }] }`, and `GET /health` is used by the compose healthcheck. Models are downloaded during `docker build` and baked into the image, so it starts offline. It runs natively on linux/arm64 (Docker or OrbStack on Apple Silicon); PyPI has no arm64 `paddlepaddle` wheel, so the Dockerfile installs it from Paddle's own index.

`src/lib/server/ocr` exposes `getOcr()` (reads `OCR_URL`) with `recognize(bytes)`. Unit tests use `createMemoryOcr()`. The HTTP contract above is the only thing the app depends on: to swap the engine (Tesseract, Apple Vision helper, ONNX), implement `OcrClient` in `src/lib/server/ocr` or serve the same `POST /ocr` from another container. The image has not been run on arm64 yet; if Paddle inference crashes there, that is the swap point. To check the real service, run `mise run ocr:test` for a curl against the fixture, or `OCR_INTEGRATION=1 pnpm test`.

## Uploads

`POST /api/upload` takes multipart `file` (PNG, JPEG, GIF, WebP, AVIF or HEIC, detected from content) and optional `lastModified` (ms) and returns `{ id }`. Signed-out requests get 401. The request must carry a `Content-Length` header (chunked uploads get 411), so the size can be checked before the body is read; a declared length over `UPLOAD_MAX_BYTES` plus 64 KiB of multipart overhead gets 413. A missing, empty or non-numeric `lastModified` is ignored. `UPLOAD_MAX_BYTES` (default 50 MiB) caps the file; set `BODY_SIZE_LIMIT` slightly above it, since adapter-node defaults to 512K and would reject normal photos. If a reverse proxy streams request bodies without buffering (for example nginx with `proxy_request_buffering off`), it forwards chunked requests and uploads will fail with 411.

## Duplicates

Every image gets a SHA-256 of the original at upload and a 64-bit difference hash (dHash) from the `hash-image` worker job. Duplicates are never blocked: `POST /api/upload` always creates the item and returns `{ id, exactDuplicates }`, the ids of earlier items with identical bytes. `GET /api/items/:id/duplicates` returns `{ exact, near }`, where near matches are within `DUPLICATE_MAX_DISTANCE` bits (default 6 of 64, integer 0 to 64), closest first. The worker queues hashing for any existing images that lack hashes each time it starts.

## Invite tokens

An invite link is `/setup?invite=<token>`. The token is a bearer secret, so after `/setup` loads the page keeps it in memory only and removes it from the address bar with `replaceState` (a reload shows the closed page; ask for a new link if needed). `/setup` is served with `Referrer-Policy: no-referrer`. The passkey plugin only reads its registration `context` from the query string of `GET /passkey/generate-register-options`, which ends up in access logs, so the token is not sent there: the client sends it in an `X-Magpie-Invite` header on the passkey requests and the server reads it from the header. The first `GET /setup?invite=...` request still carries the token in its URL, once; that is inherent to link-based invites. Fully avoiding it would need the token in the URL fragment.
