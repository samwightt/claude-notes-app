import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { MAX_HISTORY, createToasts } from "./toasts.svelte.js";

afterEach(() => vi.useRealTimers());

describe("toasts", () => {
  it("adds and dismisses toasts", () => {
    const toasts = createToasts();
    const id = toasts.error("Nope");
    expect(toasts.items).toEqual([{ id, message: "Nope", kind: "error", count: 1 }]);
    toasts.dismiss(id);
    expect(toasts.items).toEqual([]);
  });

  it("hides success toasts after a delay but keeps errors", () => {
    vi.useFakeTimers();
    const toasts = createToasts(1000);
    toasts.success("Saved");
    toasts.error("Failed");
    vi.advanceTimersByTime(1000);
    expect(toasts.items.map((t) => t.message)).toEqual(["Failed"]);
  });

  it("runs a toast action once and dismisses the toast", () => {
    const toasts = createToasts();
    const run = vi.fn<() => void>();
    const id = toasts.success("Moved", { action: { label: "Undo", run } });
    expect(toasts.undoable?.id).toBe(id);
    toasts.runAction(id);
    toasts.runAction(id);
    expect(run).toHaveBeenCalledOnce();
    expect(toasts.items).toEqual([]);
    expect(toasts.undoable).toBeUndefined();
  });

  it("keeps a toast for a custom time", () => {
    vi.useFakeTimers();
    const toasts = createToasts(1000);
    toasts.success("Moved", { hideAfter: 8000 });
    vi.advanceTimersByTime(7999);
    expect(toasts.items).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(toasts.items).toEqual([]);
  });

  it("merges identical toasts, counting them and restarting the timer", () => {
    vi.useFakeTimers();
    const toasts = createToasts(1000);
    const id = toasts.success("Note saved");
    vi.advanceTimersByTime(800);
    expect(toasts.success("Note saved")).toBe(id);
    vi.advanceTimersByTime(800);
    expect(toasts.items).toEqual([{ id, message: "Note saved", kind: "success", count: 2 }]);
    vi.advanceTimersByTime(200);
    expect(toasts.items).toEqual([]);
  });

  it("does not merge different messages, kinds or action toasts", () => {
    vi.useFakeTimers();
    const toasts = createToasts();
    const action = { label: "Undo", run: () => {} };
    toasts.success("A");
    toasts.error("A");
    toasts.success("B");
    expect(toasts.items.map((t) => t.count)).toEqual([1, 1, 1]);
    const toasts2 = createToasts();
    toasts2.success("Moved", { action });
    toasts2.success("Moved", { action });
    expect(toasts2.items).toHaveLength(2);
  });

  it("caps the visible stack, dropping the oldest", () => {
    const toasts = createToasts();
    for (const m of ["1", "2", "3", "4"]) toasts.error(m);
    expect(toasts.items.map((t) => t.message)).toEqual(["2", "3", "4"]);
  });

  it("keeps errors and action toasts when capping, evicting plain successes first", () => {
    vi.useFakeTimers();
    const toasts = createToasts();
    toasts.error("Broken");
    toasts.success("Moved", { action: { label: "Undo", run: () => {} } });
    toasts.success("One");
    toasts.success("Two");
    expect(toasts.items.map((t) => t.message)).toEqual(["Broken", "Moved", "Two"]);
  });

  it("moves a merged toast to the end so it is not evicted as oldest", () => {
    vi.useFakeTimers();
    const toasts = createToasts();
    toasts.success("A");
    toasts.success("B");
    toasts.success("C");
    toasts.success("A");
    toasts.success("D");
    expect(toasts.items.map((t) => t.message)).toEqual(["C", "A", "D"]);
  });

  it("merges errors without a timer and clears the timer on dismiss", () => {
    vi.useFakeTimers();
    const toasts = createToasts(1000);
    const err = toasts.error("Nope");
    toasts.error("Nope");
    expect(toasts.items[0].count).toBe(2);
    const ok = toasts.success("Saved");
    toasts.dismiss(ok);
    expect(vi.getTimerCount()).toBe(0);
    toasts.dismiss(err);
    expect(toasts.items).toEqual([]);
  });

  describe("history", () => {
    it("records newest first and caps at 20", () => {
      vi.useFakeTimers();
      const toasts = createToasts();
      for (let i = 1; i <= 25; i++) toasts.success(`m${i}`);
      expect(toasts.history).toHaveLength(MAX_HISTORY);
      expect(toasts.history[0].message).toBe("m25");
      expect(toasts.history[19].message).toBe("m6");
    });

    it("keeps dismissed and expired toasts", () => {
      vi.useFakeTimers();
      const toasts = createToasts(1000);
      const id = toasts.error("Failed");
      toasts.success("Saved");
      toasts.dismiss(id);
      vi.advanceTimersByTime(1000);
      expect(toasts.items).toEqual([]);
      expect(toasts.history.map((e) => e.message)).toEqual(["Saved", "Failed"]);
      expect(toasts.history[0].kind).toBe("success");
      expect(toasts.history[0].at).toBeInstanceOf(Date);
    });

    it("moves a merged toast to the top with its count", () => {
      vi.useFakeTimers();
      const toasts = createToasts();
      toasts.success("A");
      toasts.success("B");
      toasts.success("A");
      expect(toasts.history.map((e) => [e.message, e.count])).toEqual([
        ["A", 2],
        ["B", 1],
      ]);
    });

    it("does not offer the action in history after the toast button ran it", () => {
      const toasts = createToasts();
      const run = vi.fn<() => void>();
      const id = toasts.success("Moved", { action: { label: "Undo", run } });
      toasts.runAction(id);
      toasts.runHistoryAction(id);
      expect(run).toHaveBeenCalledOnce();
      expect(toasts.history[0].action).toBeUndefined();
    });

    it("notes history-only entries without showing a toast", () => {
      const toasts = createToasts();
      const run = vi.fn<() => void>();
      const id = toasts.note("error", "Upload failed", { label: "Retry", run });
      expect(toasts.items).toEqual([]);
      expect(toasts.hasUnreadError).toBe(true);
      expect(toasts.history[0]).toMatchObject({ id, kind: "error", message: "Upload failed" });
      toasts.runHistoryAction(id);
      expect(run).toHaveBeenCalledOnce();
    });

    it("keeps the liveness check given with a noted entry", () => {
      const toasts = createToasts();
      let showing = true;
      toasts.note("error", "Upload failed", undefined, () => showing);
      expect(toasts.history[0].live?.()).toBe(true);
      showing = false;
      expect(toasts.history[0].live?.()).toBe(false);
    });

    it("tracks unread errors until marked read", () => {
      vi.useFakeTimers();
      const toasts = createToasts();
      toasts.success("fine");
      expect(toasts.hasUnreadError).toBe(false);
      toasts.error("bad");
      expect(toasts.hasUnreadError).toBe(true);
      toasts.markRead();
      expect(toasts.hasUnreadError).toBe(false);
    });

    it("runs a history action once even after the toast is gone", () => {
      vi.useFakeTimers();
      const toasts = createToasts(1000);
      const run = vi.fn<() => void>();
      const id = toasts.success("Moved", { action: { label: "Undo", run } });
      vi.advanceTimersByTime(1000);
      toasts.runHistoryAction(id);
      toasts.runHistoryAction(id);
      expect(run).toHaveBeenCalledOnce();
      expect(toasts.history[0].action).toBeUndefined();
    });
  });
});
