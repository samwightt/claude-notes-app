import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { xhrUpload } from "./upload-queue.svelte.js";

class FakeXhr {
  static last: FakeXhr;
  status = 0;
  responseText = "";
  upload: {
    onprogress?: (e: { lengthComputable: boolean; loaded: number; total: number }) => void;
  } = {};
  onload?: () => void;
  onerror?: () => void;
  onabort?: () => void;
  ontimeout?: () => void;
  method = "";
  url = "";
  body: FormData | null = null;
  constructor() {
    FakeXhr.last = this;
  }
  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }
  send(body: FormData) {
    this.body = body;
  }
}

function start() {
  vi.stubGlobal("XMLHttpRequest", FakeXhr);
  const progress = vi.fn<(fraction: number) => void>();
  const file = new File(["x"], "a.png", { type: "image/png", lastModified: 1234 });
  const promise = xhrUpload("/up")(file, progress);
  return { promise, progress, xhr: FakeXhr.last };
}

afterEach(() => vi.unstubAllGlobals());

describe("xhrUpload", () => {
  it("posts the file with its last modified time and reports progress", async () => {
    const { promise, progress, xhr } = start();
    expect(xhr.method).toBe("POST");
    expect(xhr.url).toBe("/up");
    expect((xhr.body!.get("file") as File).name).toBe("a.png");
    expect(xhr.body!.get("lastModified")).toBe("1234");
    xhr.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 4 });
    expect(progress).toHaveBeenCalledWith(0.25);
    xhr.status = 201;
    xhr.onload?.();
    await expect(promise).resolves.toBeUndefined();
  });

  it("rejects with the server message", async () => {
    const { promise, xhr } = start();
    xhr.status = 415;
    xhr.responseText = JSON.stringify({ message: "Only images." });
    xhr.onload?.();
    await expect(promise).rejects.toThrow("Only images.");
  });

  it("falls back to a status message for non-JSON bodies", async () => {
    const { promise, xhr } = start();
    xhr.status = 502;
    xhr.responseText = "<html>";
    xhr.onload?.();
    await expect(promise).rejects.toThrow("Upload failed (502).");
  });

  it("explains a 413 without a body message", async () => {
    const { promise, xhr } = start();
    xhr.status = 413;
    xhr.responseText = "null";
    xhr.onload?.();
    await expect(promise).rejects.toThrow("The file is too large.");
  });

  it("rejects on network error, abort and timeout", async () => {
    for (const [hook, message] of [
      ["onerror", "network request failed"],
      ["onabort", "cancelled"],
      ["ontimeout", "timed out"],
    ] as const) {
      const { promise, xhr } = start();
      xhr[hook]?.();
      await expect(promise).rejects.toThrow(message);
    }
  });
});
