import type { BrowserCommand } from "vite-plus/test/node";

const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

const ITEM_IMAGE = /^\/items\/[^/]+\/(thumbnail|display|original|preview|favicon)$/;
const APP_ROUTE = /^\/(items|api)\//;

const installed = new WeakMap<object, Promise<unknown>>();
const unexpected = new WeakMap<object, string[]>();

export const stubAppRequests: BrowserCommand<[]> = ({ page }) => {
  const existing = installed.get(page);
  if (existing) return existing;
  const requests: string[] = [];
  unexpected.set(page, requests);
  const installing = page.route(
    (url) => APP_ROUTE.test(url.pathname),
    async (route) => {
      const { pathname } = new URL(route.request().url());
      if (route.request().method() === "GET" && ITEM_IMAGE.test(pathname)) {
        await route.fulfill({ status: 200, contentType: "image/png", body: PIXEL });
        return;
      }
      requests.push(`${route.request().method()} ${pathname}`);
      await route.abort();
    },
  );
  installed.set(page, installing);
  return installing;
};

export const takeUnexpectedRequests: BrowserCommand<[]> = ({ page }) =>
  unexpected.get(page)?.splice(0) ?? [];
