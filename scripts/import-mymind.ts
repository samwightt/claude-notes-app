import { parseArgs } from "node:util";
import { eq } from "drizzle-orm";
import { db } from "../src/lib/server/db";
import { user } from "../src/lib/server/db/auth-schema";
import { importMyMind } from "../src/lib/server/import/mymind";
import { getStorage } from "../src/lib/server/storage";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { user: { type: "string" } },
});
const [dir] = positionals;

if (!dir || !values.user) {
  console.error("Usage: pnpm import:mymind <export-dir> --user <user-id>");
  process.exit(2);
}

const [account] = await db.select({ id: user.id }).from(user).where(eq(user.id, values.user));
if (!account) {
  console.error(`No user with id ${values.user}.`);
  process.exit(2);
}

const summary = await importMyMind(dir, { db, storage: getStorage(), userId: values.user });
console.log(
  `Imported ${summary.imported}, skipped ${summary.skipped} already imported, failed ${summary.failed.length}.`,
);
for (const failure of summary.failed) console.error(`  ${failure.name}: ${failure.reason}`);
process.exit(summary.failed.length > 0 ? 1 : 0);
