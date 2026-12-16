# Backups and restore

The worker runs a backup every night at 03:41 when `BACKUP_DIR` is set. `compose.prod.yaml` sets it to `/backups` in the worker and mounts the host folder `BACKUP_HOST_DIR` (default `./backups`) there. Point `BACKUP_HOST_DIR` at a different disk, or at a folder that something else copies off the machine, so a backup does not share a disk with the data.

Each run does two things:

- **Database:** `pg_dump --format=custom` into `<dir>/db/magpie-<UTC timestamp>.dump`. Dumps older than `BACKUP_KEEP_DAYS` (default 14) are deleted, but the newest dump is always kept.
- **Originals:** every image file that an item row points to (trashed items too) is copied to `<dir>/files/originals/<id>`. Existing copies are skipped, so runs after the first are fast. Copies are never deleted, so a file removed by purging the trash stays in the backup. Thumbnails, display copies and link previews are not backed up because they can be rebuilt.

Backups are not silent. If the dump or any file copy fails, the job fails, is logged by the worker and retried with the usual backoff, and the run shows as failed under the job status in Settings. A partial dump is never left behind under the final name.

To check the destination, look at the newest file in `<dir>/db` and the count under `<dir>/files/originals`.

## Restore drill

Do this on a fresh stack, and repeat it now and then to be sure the backups work.

1. Start the stack with empty volumes: `docker compose -f compose.prod.yaml --env-file .env up -d db storage` and wait for both to be healthy.
2. Restore the database from the newest dump (the dump comes from the same Postgres major version):

   ```
   docker compose -f compose.prod.yaml exec -T db pg_restore --clean --if-exists --no-owner -U "$POSTGRES_USER" -d "$POSTGRES_DB" < backups/db/magpie-<timestamp>.dump
   ```

3. Put the original files back into object storage. This only uploads files that are missing from storage and takes the content type from the item rows:

   ```
   docker compose -f compose.prod.yaml run --rm -v "$PWD/backups:/backups:ro" worker node_modules/.bin/tsx scripts/restore-files.ts /backups
   ```

   It lists any item whose file is not in the backup and exits non-zero if there are any.

4. Start everything: `docker compose -f compose.prod.yaml --env-file .env up -d`. The migration job applies any newer migrations.
5. Thumbnails and display copies come back by themselves: the repair sweep runs every 15 minutes, notices the missing derived files and queues the jobs. OCR text is stored in the database and needs no rebuild.
6. Check the library: counts on the board, an old image opens, search finds an item.

Passkeys are tied to the hostname, so use the same `ORIGIN` and `PASSKEY_RP_ID` as before or nobody can sign in with an existing passkey.

## Not covered

- The backups live wherever `BACKUP_HOST_DIR` points. Off-site copies are up to you (Time Machine, `rsync`, `rclone` to a bucket).
- Restoring Postgres into a different major version needs a dump from that version or an upgrade path.
