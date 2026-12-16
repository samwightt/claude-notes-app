import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { xhrPost, xhrUpload } from "./upload-queue.svelte.js";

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

  it("maps statuses to friendly messages without leaking the response", async () => {
    for (const [status, body, message] of [
      [415, JSON.stringify({ message: "raw server text" }), "isn't supported"],
      [502, "<html>Internal Error</html>", "server had a problem"],
      [413, "null", "too large"],
      [418, "teapot", "Something went wrong"],
    ] as const) {
      const { promise, xhr } = start();
      xhr.status = status;
      xhr.responseText = body;
      xhr.onload?.();
      const error = await promise.catch((e: Error) => e);
      expect((error as Error).message).toContain(message);
      expect((error as Error).message).not.toContain("raw server text");
      expect((error as Error).message).not.toContain("Internal Error");
    }
  });

  it("rejects on network error, abort and timeout", async () => {
    for (const [hook, message] of [
      ["onerror", "Network problem"],
      ["onabort", "cancelled"],
      ["ontimeout", "timed out"],
    ] as const) {
      const { promise, xhr } = start();
      xhr[hook]?.();
      await expect(promise).rejects.toThrow(message);
    }
  });
});

describe("xhrPost", () => {
  it("sends extra fields and returns the group id from the response", async () => {
    vi.stubGlobal("XMLHttpRequest", FakeXhr);
    const file = new File(["x"], "a.png", { type: "image/png" });
    const promise = xhrPost("/up", file, () => undefined, { groupId: "g1" });
    const xhr = FakeXhr.last;
    expect(xhr.body!.get("groupId")).toBe("g1");
    xhr.status = 201;
    xhr.responseText = JSON.stringify({ id: "i", groupId: "g2" });
    xhr.onload?.();
    await expect(promise).resolves.toEqual({ groupId: "g2" });
  });

  it("returns no group id when the response has none", async () => {
    vi.stubGlobal("XMLHttpRequest", FakeXhr);
    const promise = xhrPost("/up", new File(["x"], "a.png"), () => undefined);
    const xhr = FakeXhr.last;
    xhr.status = 201;
    xhr.responseText = "not json";
    xhr.onload?.();
    await expect(promise).resolves.toEqual({});
  });
});
