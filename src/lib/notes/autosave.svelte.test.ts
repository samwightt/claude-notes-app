import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createAutosave, putNoteBody } from "./autosave.svelte.js";

const saved = () => vi.fn<(body: string) => Promise<boolean>>(async () => true);

describe("createAutosave", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("debounces rapid typing into one save of the latest text", async () => {
    const save = saved();
    const autosave = createAutosave({ initial: "", save, delay: 500 });
    for (const text of ["h", "he", "hel", "hello"]) {
      autosave.change(text);
      await vi.advanceTimersByTimeAsync(100);
    }
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(500);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith("hello");
    expect(autosave.status).toBe("saved");
    expect(autosave.dirty).toBe(false);
  });

  it("flushes pending text immediately", async () => {
    const save = saved();
    const autosave = createAutosave({ initial: "a", save, delay: 500 });
    autosave.change("ab");
    expect(await autosave.flush()).toBe("saved");
    expect(save).toHaveBeenCalledWith("ab");
    await vi.advanceTimersByTimeAsync(1000);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("does not save when nothing changed", async () => {
    const save = saved();
    const autosave = createAutosave({ initial: "a", save });
    autosave.change("b");
    autosave.change("a");
    expect(await autosave.flush()).toBe("saved");
    expect(save).not.toHaveBeenCalled();
    expect(autosave.status).toBe("saved");
  });

  it("keeps the edit and reports an error when a save fails, then retries", async () => {
    const save = vi.fn<(body: string) => Promise<boolean>>().mockResolvedValueOnce(false);
    save.mockResolvedValue(true);
    const autosave = createAutosave({ initial: "a", save });
    autosave.change("ab");
    expect(await autosave.flush()).toBe("error");
    expect(autosave.status).toBe("error");
    expect(autosave.dirty).toBe(true);
    expect(await autosave.flush()).toBe("saved");
    expect(save).toHaveBeenLastCalledWith("ab");
    expect(autosave.saved).toBe("ab");
  });

  it("saves text typed while a save is in flight", async () => {
    let release: (ok: boolean) => void = () => {};
    const save = vi
      .fn<(body: string) => Promise<boolean>>()
      .mockImplementationOnce(() => new Promise((resolve) => (release = resolve)));
    save.mockResolvedValue(true);
    const autosave = createAutosave({ initial: "", save });
    autosave.change("one");
    const flushing = autosave.flush();
    autosave.change("one two");
    release(true);
    expect(await flushing).toBe("saved");
    expect(save.mock.calls.map(([body]) => body)).toEqual(["one", "one two"]);
    expect(autosave.dirty).toBe(false);
  });

  it("refuses to save an empty note and can revert to the last saved text", async () => {
    const save = saved();
    const autosave = createAutosave({ initial: "keep", save });
    autosave.change("  ");
    expect(await autosave.flush()).toBe("empty");
    expect(autosave.status).toBe("empty");
    expect(save).not.toHaveBeenCalled();
    expect(autosave.revert()).toBe("keep");
    expect(autosave.dirty).toBe(false);
  });
});

describe("putNoteBody", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("PUTs the text as JSON and reports success", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await putNoteBody("n1", "hi")).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith("/api/notes/n1", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ body: "hi" }),
      keepalive: true,
    });
  });

  it("reports failure for error responses and network errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () => new Response(null, { status: 500 })),
    );
    expect(await putNoteBody("n1", "hi")).toBe(false);
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () => {
        throw new TypeError("offline");
      }),
    );
    expect(await putNoteBody("n1", "hi")).toBe(false);
  });
});
