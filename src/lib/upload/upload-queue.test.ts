import { describe, expect, it, vi } from "vite-plus/test";
import { UploadError } from "./upload-errors.js";
import {
  createUploadQueue,
  filesFromTransfer,
  hasFiles,
  type Uploader,
} from "./upload-queue.svelte.js";

function file(name: string) {
  return new File(["x"], name, { type: "image/png" });
}

function deferred() {
  let resolve!: () => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("createUploadQueue", () => {
  it("uploads every file and keeps going when one fails", async () => {
    const upload: Uploader = async (f) => {
      if (f.name === "bad.png") throw new UploadError({ kind: "http", status: 415 });
    };
    const onSettled = vi.fn<() => void>();
    const queue = createUploadQueue({ upload, onSettled });
    queue.add([file("a.png"), file("bad.png"), file("c.png")]);
    await tick();
    expect(queue.entries.map((e) => [e.name, e.status])).toEqual([
      ["a.png", "done"],
      ["bad.png", "error"],
      ["c.png", "done"],
    ]);
    expect(queue.entries[1].error).toContain("isn't supported");
    expect(onSettled).toHaveBeenCalledTimes(1);
  });

  it("limits concurrency", async () => {
    const gates = [deferred(), deferred(), deferred()];
    let started = 0;
    const upload: Uploader = () => gates[started++].promise;
    const queue = createUploadQueue({ upload, concurrency: 2 });
    queue.add([file("a.png"), file("b.png"), file("c.png")]);
    await tick();
    expect(started).toBe(2);
    expect(queue.entries.map((e) => e.status)).toEqual(["uploading", "uploading", "queued"]);
    gates[0].resolve();
    await tick();
    expect(started).toBe(3);
    gates[1].resolve();
    gates[2].resolve();
    await tick();
    expect(queue.entries.every((e) => e.status === "done")).toBe(true);
  });

  it("records progress and names unnamed files", async () => {
    const gate = deferred();
    const upload: Uploader = (_f, onProgress) => {
      onProgress(0.5);
      return gate.promise;
    };
    const queue = createUploadQueue({ upload });
    queue.add([new File(["x"], "", { type: "image/png" })]);
    await tick();
    expect(queue.entries[0]).toMatchObject({ name: "pasted image", progress: 0.5 });
    gate.resolve();
  });

  it("clears finished entries only", async () => {
    const gate = deferred();
    const upload: Uploader = (f) => (f.name === "slow.png" ? gate.promise : Promise.resolve());
    const queue = createUploadQueue({ upload });
    queue.add([file("fast.png"), file("slow.png")]);
    await tick();
    queue.clearFinished();
    expect(queue.entries.map((e) => e.name)).toEqual(["slow.png"]);
    gate.resolve();
  });
});

describe("retrying failed uploads", () => {
  function flaky() {
    let fail = true;
    const upload: Uploader = async () => {
      if (fail) throw new UploadError({ kind: "network" });
    };
    return { upload, heal: () => (fail = false) };
  }

  it("shows a generic message for unexpected errors", async () => {
    const queue = createUploadQueue({
      upload: async () => {
        throw new Error("raw <html> internal error");
      },
    });
    queue.add([file("a.png")]);
    await tick();
    expect(queue.entries[0].error).toBe("Something went wrong. Try again.");
  });

  it("retries one failed file", async () => {
    const { upload, heal } = flaky();
    const onSettled = vi.fn<() => void>();
    const queue = createUploadQueue({ upload, onSettled });
    queue.add([file("a.png"), file("b.png")]);
    await tick();
    heal();
    queue.retry(queue.entries[0].id);
    expect(queue.entries[0]).toMatchObject({ status: "uploading", error: null, progress: 0 });
    await tick();
    expect(queue.entries.map((e) => e.status)).toEqual(["done", "error"]);
    expect(onSettled).toHaveBeenCalledTimes(2);
  });

  it("retries all failed files and ignores others", async () => {
    const { upload, heal } = flaky();
    const queue = createUploadQueue({ upload });
    queue.add([file("a.png"), file("b.png")]);
    await tick();
    heal();
    queue.retryFailed();
    await tick();
    expect(queue.entries.map((e) => e.status)).toEqual(["done", "done"]);
    const before = queue.entries;
    queue.retry(before[0].id);
    queue.retry(999);
    expect(queue.entries).toEqual(before);
  });

  it("cannot retry a dismissed file", async () => {
    const { upload, heal } = flaky();
    const queue = createUploadQueue({ upload });
    queue.add([file("a.png")]);
    await tick();
    const { id } = queue.entries[0];
    queue.dismiss(id);
    heal();
    queue.retry(id);
    expect(queue.entries).toEqual([]);
  });
});

describe("transfer helpers", () => {
  it("reads files and detects file drags", () => {
    const transfer = { files: [file("a.png")], types: ["Files"] } as unknown as DataTransfer;
    expect(filesFromTransfer(transfer)).toHaveLength(1);
    expect(filesFromTransfer(null)).toEqual([]);
    expect(hasFiles(transfer)).toBe(true);
    expect(hasFiles({ files: [], types: ["text/plain"] } as unknown as DataTransfer)).toBe(false);
  });

  it("reports failures with their file and a settled summary per run", async () => {
    const upload: Uploader = async (f) => {
      if (f.name === "bad.png") throw new UploadError({ kind: "http", status: 415 });
    };
    const onFailed = vi.fn<(entry: unknown, file: File) => void>();
    const onSettled = vi.fn<(summary: { succeeded: number; failed: number }) => void>();
    const queue = createUploadQueue({ upload, onFailed, onSettled });
    const bad = file("bad.png");
    queue.add([file("ok.png"), bad]);
    await tick();
    expect(onFailed).toHaveBeenCalledOnce();
    expect(onFailed.mock.calls[0][0]).toMatchObject({ name: "bad.png", status: "error" });
    expect(onFailed.mock.calls[0][1]).toBe(bad);
    expect(onSettled).toHaveBeenCalledWith({ succeeded: 1, failed: 1 });
    queue.add([file("next.png")]);
    await tick();
    expect(onSettled).toHaveBeenLastCalledWith({ succeeded: 1, failed: 0 });
  });
});
