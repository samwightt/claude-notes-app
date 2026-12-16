import type { BrowserCommand } from "vite-plus/test/node";

const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

const ITEM_IMAGE = /^\/items\/[^/]+\/(thumbnail|display|original)$/;
const APP_ROUTE = /^\/(items|api)\//;

const installed = new WeakSet<object>();
const unexpected: string[] = [];

export const stubAppRequests: BrowserCommand<[]> = async ({ context }) => {
  if (installed.has(context)) return;
  installed.add(context);
  await context.route(
    (url) => APP_ROUTE.test(url.pathname),
    async (route) => {
      const { pathname } = new URL(route.request().url());
      if (route.request().method() === "GET" && ITEM_IMAGE.test(pathname)) {
        await route.fulfill({ status: 200, contentType: "image/png", body: PIXEL });
        return;
      }
      unexpected.push(`${route.request().method()} ${pathname}`);
      await route.abort();
    },
  );
};

export const takeUnexpectedRequests: BrowserCommand<[]> = () => unexpected.splice(0);
