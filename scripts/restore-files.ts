import { db } from "../src/lib/server/db";
import { restoreOriginals } from "../src/lib/server/backup/files";
import { getStorage } from "../src/lib/server/storage";

const [dir] = process.argv.slice(2);
if (!dir) {
  console.error("Usage: pnpm restore:files <backup-dir>");
  process.exit(2);
}

const result = await restoreOriginals({ db, storage: getStorage(), dir });
console.log(
  `Restored ${result.restored}, already in storage ${result.present}, missing from backup ${result.missing.length}, failed ${result.failed.length}.`,
);
for (const key of result.missing) console.error(`  missing from backup: ${key}`);
for (const failure of result.failed) console.error(`  ${failure.key}: ${failure.reason}`);
process.exit(result.missing.length + result.failed.length > 0 ? 1 : 0);
