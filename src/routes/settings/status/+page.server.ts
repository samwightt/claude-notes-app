import { error, fail } from "@sveltejs/kit";
import { getConfig } from "../../../lib/server/config";
import { requireUser } from "../../../lib/server/authz";
import { db } from "../../../lib/server/db";
import { listRuns } from "../../../lib/server/jobs/runs";
import { workerTablesExist } from "../../../lib/server/jobs/worker-tables";
import { jobCounts, listFailures, retryAll, retryItem } from "../../../lib/server/jobs/status";
import { retryKinds, type RetryKind } from "../../../lib/status/types";
import type { Actions, PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ locals }) => {
  const user = requireUser(locals.user);
  const [workerStarted, counts, runs, failures] = await Promise.all([
    workerTablesExist(db),
    jobCounts(db, user.id),
    listRuns(db),
    listFailures(db, user.id),
  ]);
  return {
    workerStarted,
    counts,
    runs: runs.map((run) => ({ ...run, ranAt: run.ranAt?.toISOString() ?? null })),
    failures: failures.map((failure) => ({ ...failure, at: failure.at?.toISOString() ?? null })),
  };
};

export const actions: Actions = {
  retry: async ({ locals, request }) => {
    const user = requireUser(locals.user);
    const form = await request.formData();
    const itemId = form.get("itemId");
    const kind = form.get("kind");
    if (typeof itemId !== "string" || !retryKinds.includes(kind as RetryKind)) {
      return fail(400, { message: "Choose an item to retry." });
    }
    if (!(await retryItem(db, user.id, itemId, kind as RetryKind))) error(404, "Item not found");
    return { retried: 1 };
  },
  retryAll: async ({ locals }) => {
    const user = requireUser(locals.user);
    return { retried: await retryAll(db, user.id, undefined, getConfig().limits.retryAllLimit) };
  },
};
