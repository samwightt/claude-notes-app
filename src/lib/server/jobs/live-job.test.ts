import { describe, expect, it } from "vite-plus/test";
import { addTestJob, createWorkerTestDb, setTestJob } from "../db/test-helpers";
import { hasLiveJob, THUMBNAIL_TASK } from "./queue";

async function setup() {
  const db = await createWorkerTestDb();
  const live = (itemId: string) => hasLiveJob(db.$client as never, `${THUMBNAIL_TASK}:${itemId}`);
  const add = (itemId: string, maxAttempts = 5) =>
    addTestJob(db, THUMBNAIL_TASK, { itemId, userId: "u" }, { maxAttempts });
  return { db, live, add };
}

describe("hasLiveJob against the real graphile-worker schema", () => {
  it("treats a queued job as live", async () => {
    const { add, live } = await setup();
    await add("queued");
    expect(await live("queued")).toBe(true);
  });

  it("treats a locked job as live even with no attempts left", async () => {
    const { db, add, live } = await setup();
    await add("locked", 1);
    await setTestJob(db, `${THUMBNAIL_TASK}:locked`, { locked: true, attempts: 1 });
    expect(await live("locked")).toBe(true);
  });

  it("treats a job that is still retrying as live", async () => {
    const { db, add, live } = await setup();
    await add("retrying");
    await setTestJob(db, `${THUMBNAIL_TASK}:retrying`, { attempts: 2, lastError: "boom" });
    expect(await live("retrying")).toBe(true);
  });

  it("treats an exhausted, unlocked job as not live", async () => {
    const { db, add, live } = await setup();
    await add("exhausted", 3);
    await setTestJob(db, `${THUMBNAIL_TASK}:exhausted`, { attempts: 3, lastError: "dead" });
    expect(await live("exhausted")).toBe(false);
  });

  it("treats a missing job as not live", async () => {
    const { live } = await setup();
    expect(await live("never-added")).toBe(false);
  });
});
