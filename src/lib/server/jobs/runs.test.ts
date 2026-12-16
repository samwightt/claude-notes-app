import { describe, expect, it, vi } from "vite-plus/test";
import { createTestDb } from "../db/test-helpers";
import { OCR_SWEEP_TASK, SWEEP_TASK } from "./queue";
import { listRuns, sweepSummary, trackRun } from "./runs";

describe("trackRun", () => {
  it("records the time, duration and summary of a successful run", async () => {
    const db = await createTestDb();
    const times = [new Date("2026-01-01T00:00:00Z"), new Date("2026-01-01T00:00:02Z")];
    await trackRun(
      db,
      SWEEP_TASK,
      async () => "3 fixed",
      () => times.shift()!,
    );
    const run = (await listRuns(db)).find((r) => r.task === SWEEP_TASK)!;
    expect(run).toMatchObject({ ok: true, summary: "3 fixed", durationMs: 2000, error: null });
    expect(run.ranAt).toEqual(new Date("2026-01-01T00:00:00Z"));
  });

  it("records a failure and rethrows it, replacing the previous run", async () => {
    const db = await createTestDb();
    await trackRun(db, SWEEP_TASK, async () => "fine");
    await expect(
      trackRun(db, SWEEP_TASK, async () => {
        throw new Error("storage down");
      }),
    ).rejects.toThrow("storage down");
    const run = (await listRuns(db)).find((r) => r.task === SWEEP_TASK)!;
    expect(run).toMatchObject({
      ok: false,
      error: "Unexpected error. See the server log.",
      summary: null,
    });
  });

  it("lists tasks that never ran with empty fields", async () => {
    const db = await createTestDb();
    const run = (await listRuns(db)).find((r) => r.task === OCR_SWEEP_TASK)!;
    expect(run).toMatchObject({ ranAt: null, ok: null, label: "OCR sweep" });
  });

  it("does not hide the job's own result when recording fails", async () => {
    const db = await createTestDb();
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = {
      insert: () => {
        throw new Error("db gone");
      },
    } as unknown as typeof db;
    await expect(trackRun(broken, SWEEP_TASK, async () => "ok")).resolves.toBeUndefined();
    expect(error).toHaveBeenCalled();
  });
});

describe("sweepSummary", () => {
  it("describes a sweep result", () => {
    expect(sweepSummary({ checked: 5, enqueued: 2, failed: 1, abandoned: 0 })).toBe(
      "2 re-enqueued of 5 checked, 1 errors, 0 given up",
    );
  });
});
