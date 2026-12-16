import { describe, expect, it, vi } from "vite-plus/test";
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
      if (f.name === "bad.png") throw new Error("Only images.");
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
    expect(queue.entries[1].error).toBe("Only images.");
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

describe("transfer helpers", () => {
  it("reads files and detects file drags", () => {
    const transfer = { files: [file("a.png")], types: ["Files"] } as unknown as DataTransfer;
    expect(filesFromTransfer(transfer)).toHaveLength(1);
    expect(filesFromTransfer(null)).toEqual([]);
    expect(hasFiles(transfer)).toBe(true);
    expect(hasFiles({ files: [], types: ["text/plain"] } as unknown as DataTransfer)).toBe(false);
  });
});
