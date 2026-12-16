import { createHash } from "node:crypto";
import { expect, test as base } from "@playwright/test";

export const CLIENT_IP_HEADER = "x-test-client-ip";

function clientIpFor(testId: string, retry: number) {
  const [a, b, c] = createHash("sha256").update(`${testId}:${retry}`).digest();
  return `10.${a}.${b}.${c}`;
}

export const test = base.extend({
  extraHTTPHeaders: async ({ browserName: _browserName }, use, testInfo) => {
    await use({ [CLIENT_IP_HEADER]: clientIpFor(testInfo.testId, testInfo.retry) });
  },
});

export { expect };
