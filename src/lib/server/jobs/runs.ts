import { publicReason } from "./public-error";
import { sql } from "drizzle-orm";
import type { Database } from "../db/types";
import { sweepRuns } from "../db/schema";
import {
  OCR_SWEEP_TASK,
  PURGE_DEVICE_LINKS_TASK,
  PURGE_INVITES_TASK,
  PURGE_SIGN_IN_EVENTS_TASK,
  PURGE_TRASH_TASK,
  SWEEP_TASK,
} from "./queue";

export const recordedTasks = [
  { task: SWEEP_TASK, label: "Thumbnail repair" },
  { task: OCR_SWEEP_TASK, label: "OCR sweep" },
  { task: PURGE_INVITES_TASK, label: "Invite purge" },
  { task: PURGE_DEVICE_LINKS_TASK, label: "Device link purge" },
  { task: PURGE_SIGN_IN_EVENTS_TASK, label: "Sign-in event purge" },
  { task: PURGE_TRASH_TASK, label: "Trash purge" },
] as const;

export function sweepSummary(result: {
  checked: number;
  enqueued: number;
  failed: number;
  abandoned: number;
}) {
  return `${result.enqueued} re-enqueued of ${result.checked} checked, ${result.failed} errors, ${result.abandoned} given up`;
}

export async function trackRun(
  db: Database,
  task: string,
  run: () => Promise<string | void>,
  now = () => new Date(),
) {
  const started = now();
  let outcome: { ok: true; summary: string | null } | { ok: false; error: string };
  let failure: unknown;
  try {
    outcome = { ok: true, summary: (await run()) ?? null };
  } catch (error) {
    failure = error;
    outcome = { ok: false, error: publicReason(error) };
  }
  const values = {
    task,
    ranAt: started,
    durationMs: Math.max(0, now().getTime() - started.getTime()),
    ok: outcome.ok,
    summary: outcome.ok ? outcome.summary : null,
    error: outcome.ok ? null : outcome.error,
  };
  try {
    await db
      .insert(sweepRuns)
      .values(values)
      .onConflictDoUpdate({
        target: sweepRuns.task,
        set: {
          ranAt: sql`excluded."ranAt"`,
          durationMs: sql`excluded."durationMs"`,
          ok: sql`excluded."ok"`,
          summary: sql`excluded."summary"`,
          error: sql`excluded."error"`,
        },
      });
  } catch (error) {
    console.error(`Could not record the run of ${task}`, error);
  }
  if (!outcome.ok) throw failure;
}

export async function listRuns(db: Database) {
  const rows = await db.select().from(sweepRuns);
  return recordedTasks.map(({ task, label }) => {
    const row = rows.find((candidate) => candidate.task === task);
    return {
      task,
      label,
      ranAt: row?.ranAt ?? null,
      ok: row?.ok ?? null,
      summary: row?.summary ?? null,
      error: row?.error ?? null,
      durationMs: row?.durationMs ?? null,
    };
  });
}
