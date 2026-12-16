import { afterAll, afterEach, beforeAll } from "vite-plus/test";
import { commands } from "vite-plus/test/browser";

beforeAll(async () => {
  await commands.stubAppRequests();
});

async function failOnUnexpectedRequests() {
  const unexpected = await commands.takeUnexpectedRequests();
  if (unexpected.length > 0) {
    throw new Error(`component tests must not reach the app server: ${unexpected.join(", ")}`);
  }
}

afterEach(failOnUnexpectedRequests);
afterAll(failOnUnexpectedRequests);

declare module "vite-plus/test/browser" {
  interface BrowserCommands {
    stubAppRequests: () => Promise<void>;
    takeUnexpectedRequests: () => Promise<string[]>;
  }
}
