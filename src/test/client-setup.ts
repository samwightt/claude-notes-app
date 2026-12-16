import { afterEach, beforeAll } from "vite-plus/test";
import { commands } from "vite-plus/test/browser";

beforeAll(async () => {
  await commands.stubAppRequests();
});

afterEach(async () => {
  const unexpected = await commands.takeUnexpectedRequests();
  if (unexpected.length > 0) {
    throw new Error(`component tests must not reach the app server: ${unexpected.join(", ")}`);
  }
});

declare module "vite-plus/test/browser" {
  interface BrowserCommands {
    stubAppRequests: () => Promise<void>;
    takeUnexpectedRequests: () => Promise<string[]>;
  }
}
