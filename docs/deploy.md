# Deploying Magpie on the Mac Mini

Magpie runs as a Docker Compose stack (`compose.prod.yaml`): the web app, the background worker, a one-shot migration job, Postgres, RustFS (S3) and the OCR service. Only the app is published, on `127.0.0.1:3000`. Postgres, RustFS and OCR have no published ports at all. HTTPS comes from `tailscale serve` in front of the app.

## One-time setup

1. Install OrbStack (or Docker Desktop) and Tailscale on the Mac, and enable HTTPS certificates for the tailnet.
2. Pick the tailnet hostname before anything else, for example `magpie.tail1234.ts.net`. Passkeys are bound to it, so changing it later orphans every passkey.
3. Clone the repo and create `.env` from `.env.example`. For production set at least:

   | Variable                                            | Value                                                                                     |
   | --------------------------------------------------- | ----------------------------------------------------------------------------------------- |
   | `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Real values. Use letters and digits in the password (it is placed in a connection URL).   |
   | `S3_ACCESS_KEY`, `S3_SECRET_KEY`                    | Real values, secret at least 8 characters.                                                |
   | `BETTER_AUTH_SECRET`                                | A long random string (`openssl rand -hex 32`).                                            |
   | `ORIGIN`                                            | `https://magpie.tail1234.ts.net`                                                          |
   | `PASSKEY_RP_ID`                                     | `magpie.tail1234.ts.net` (no scheme or port).                                             |
   | `PASSWORD_AUTH`                                     | Optional. `on` enables password sign-in; the default in the stack is `off`.               |
   | `UPLOAD_MAX_BYTES`, `BODY_SIZE_LIMIT`               | Optional. Defaults are 50 MiB and slightly more. `BODY_SIZE_LIMIT` must exceed the first. |
   | `CLIENT_IP_HEADER`                                  | Defaults to `x-forwarded-for`, which `tailscale serve` sets. Required in production.      |

   The stack sets the in-network `DATABASE_URL`, `S3_ENDPOINT` and `OCR_URL` itself, and the app refuses to start in production with example credentials.

4. Start everything: `docker compose -f compose.prod.yaml --env-file .env up -d --build`. The first build takes a while, mostly the OCR image. The `migrate` job runs first and applies the Drizzle migrations; the app and worker wait for it.
5. Publish it over HTTPS: `tailscale serve --bg 3000` (serves `https://<hostname>` to the tailnet, proxying to `127.0.0.1:3000`).
6. Open the HTTPS URL, create the first account on `/setup` and register a passkey. If you set `SETUP_TOKEN` it is asked for here; leave it unset on a private tailnet. Later accounts need an invite from Settings.

## Installing on iPhone, iPad and the Mac

Open the HTTPS URL in Safari, then Share, then Add to Home Screen. It launches full screen with the Magpie icon and needs no service worker or offline support. On a Mac, use Safari's File, Add to Dock, or Chrome's install button. Sign in with a passkey as usual; passkeys belong to the hostname, so an installed copy and the Safari tab share them. iOS cannot make a home-screen app a share target, which is why saving from the share sheet uses a Shortcut instead.

The status bar area is painted dark in both themes so its white text stays readable. The icons are generated from one file: edit `assets/icon.svg` and run `pnpm icons`, then commit `static/icons`.

## Backups

The worker backs up the database and the original files every night when `BACKUP_DIR` is set (the production stack sets it). See `docs/backups.md` for the destination, retention and the restore drill.

## Updating

```
git pull
docker compose -f compose.prod.yaml --env-file .env up -d --build
```

Migrations run again on every `up`; the data lives in the `pgdata` and `s3data` named volumes and survives `down` and `up` (never use `down -v`). Containers have `restart: unless-stopped`, so they come back after a reboot once Docker starts.

## Logs and checks

- `docker compose -f compose.prod.yaml ps` shows health. The app check requests `/login`.
- `docker compose -f compose.prod.yaml logs -f app worker`.
- A production start that exits straight away is almost always a config problem; the log names the variable.

## Importing from MyMind

With the stack running: `docker compose -f compose.prod.yaml run --rm -v /path/to/export:/export:ro app node_modules/.bin/tsx scripts/import-mymind.ts /export --user <user-id>` (the id is in the `user` table). Re-running skips what is already imported.

## Object store credentials

By default the app and worker use the same key pair as the RustFS root account, and the app creates the bucket on first use. For a tighter setup (issue #403): set `RUSTFS_ROOT_ACCESS_KEY` and `RUSTFS_ROOT_SECRET_KEY` in `.env` so RustFS gets its own root credentials, create the `magpie` bucket yourself, and create a RustFS user whose policy allows `s3:GetObject`, `s3:PutObject`, `s3:DeleteObject` and `s3:ListBucket` on that bucket only (`ListBucket` is needed because the app checks the bucket with a HEAD request on first use). Put that user's key pair in `S3_ACCESS_KEY` and `S3_SECRET_KEY`. The RustFS console is not published; reach it with a temporary port mapping. None of this is automated, and it has not been verified against RustFS 1.0.4.

## Not covered by CI

CI builds the image on amd64 only. These need checking by hand on the Mac (arm64):

- `docker compose -f compose.prod.yaml build` succeeds, including `sharp` and the OCR image.
- All services reach healthy; `migrate` exits 0.
- A passkey can be registered and a large photo uploaded over the `tailscale serve` URL.
- The first nightly backup produces a dump in `backups/db` and files in `backups/files`, and the restore drill in `docs/backups.md` works on a fresh stack (needs `pg_dump` 18 in the image to run on arm64).
- Installed from Safari on an iPhone and iPad, the app launches full screen with the Magpie icon, the status bar and notch area look right in both orientations, back and forward work, and passkey sign-in works from the installed app.
- After a reboot the stack comes back and the data is still there.
- The app, worker and migrate containers run with a read-only root filesystem, `/tmp` as a tmpfs, no capabilities and `no-new-privileges`. If one of them fails with "read-only file system" in its log, note the path and remove `read_only: true` for that service until it is fixed.
- The OCR container is capped at `OCR_MEM_LIMIT` (default 4g) and 256 processes. Upload a few photos and check that OCR still completes; raise the limit in `.env` if it is killed (`docker inspect` shows `OOMKilled`).

## Hardening

The app, worker, migration job and OCR service drop all Linux capabilities and cannot gain privileges. Not done yet, because both need a real Docker run to verify: a separate non-superuser Postgres role for the app and worker, and a production-only runtime image.
