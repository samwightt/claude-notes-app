import { describe, expect, it, vi } from "vite-plus/test";

const run = vi.fn<(...args: unknown[]) => Promise<{ promise: Promise<void> }>>();
const taskList = { "generate-thumbnail": () => {}, "recognize-text": () => {} };

vi.mock("graphile-worker", () => ({ run }));
vi.mock("./lib/server/jobs/tasks", () => ({ taskList }));

describe("worker", () => {
  it("runs the task list against DATABASE_URL until the runner stops", async () => {
    run.mockResolvedValue({ promise: Promise.resolve() });
    vi.stubEnv("DATABASE_URL", "postgres://example/db");
    await import("./worker");
    expect(run).toHaveBeenCalledWith({
      connectionString: "postgres://example/db",
      concurrency: 2,
      taskList,
    });
  });
});
