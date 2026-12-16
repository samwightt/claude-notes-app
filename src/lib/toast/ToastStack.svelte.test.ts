import "../../app.css";
import { page } from "vite-plus/test/browser";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { createRawSnippet } from "svelte";
import ToastStack from "./ToastStack.svelte";
import Toaster from "./Toaster.svelte";
import UploadToast from "../upload/UploadToast.svelte";
import { createToasts } from "./toasts.svelte.js";
import { inStack, stack } from "./stack.svelte.js";

const clearance = () => document.documentElement.style.getPropertyValue("--toast-clearance");

describe("ToastStack", () => {
  afterEach(() => page.viewport(414, 896));

  it("publishes clearance for a toast and releases it when the toast goes", async () => {
    const toasts = createToasts();
    const children = createRawSnippet(() => ({ render: () => "<div id='slot'></div>" }));
    render(ToastStack, { props: { children } });
    expect(clearance()).toBe("");
    const screen = await render(Toaster, {
      props: { toasts },
      target: document.querySelector("#slot")!,
    });
    const id = toasts.success("Moved to trash", {
      action: { label: "Undo", run: vi.fn<() => void>() },
    });
    await expect.poll(clearance).toMatch(/^calc\([\d.]+px \+/);
    toasts.dismiss(id);
    await expect.poll(clearance).toBe("");
    await screen.unmount();
  });

  it("stacks the upload toast and the toaster in one container without overlap", async () => {
    const toasts = createToasts();
    const toaster = createRawSnippet(() => ({ render: () => "<div id='slot'></div>" }));
    render(ToastStack, { props: { children: toaster } });
    render(Toaster, { props: { toasts }, target: document.querySelector("#slot")! });
    toasts.success("Moved to trash");
    render(UploadToast, {
      props: {
        entries: [{ id: 1, name: "a.png", status: "uploading", progress: 0.2, error: null }],
        dismiss: vi.fn<(id: number) => void>(),
        clearFinished: vi.fn<() => void>(),
        retry: vi.fn<(id: number) => void>(),
        retryFailed: vi.fn<() => void>(),
      },
    });
    await expect.element(page.getByText("Moved to trash")).toBeVisible();
    const upload = page.getByRole("region", { name: "Uploads" });
    await expect.element(upload).toBeVisible();
    await expect
      .poll(
        () =>
          document.querySelector(".toast[data-kind]")!.getBoundingClientRect().bottom -
          document.querySelector("section")!.getBoundingClientRect().top,
      )
      .toBeLessThanOrEqual(0.5);
    expect(document.querySelector("section")!.parentElement).toBe(document.querySelector(".stack"));
  });
});

describe("inStack", () => {
  it("leaves the node in place when there is no stack", () => {
    const previous = stack.host;
    stack.host = null;
    const node = document.createElement("div");
    document.body.append(node);
    expect(inStack(node)).toBeUndefined();
    expect(node.parentElement).toBe(document.body);
    node.remove();
    stack.host = previous;
  });
});
