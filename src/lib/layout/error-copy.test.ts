import { describe, expect, it } from "vite-plus/test";
import { errorCopy } from "./error-copy";

describe("errorCopy", () => {
  it("explains a missing page without a retry", () => {
    expect(errorCopy(404)).toMatchObject({ title: "Not found", retry: false });
  });

  it("explains missing access for 401 and 403", () => {
    expect(errorCopy(403).title).toBe("No access");
    expect(errorCopy(401).title).toBe("No access");
    expect(errorCopy(403).retry).toBe(false);
  });

  it("offers a retry for server errors", () => {
    expect(errorCopy(500)).toMatchObject({ title: "Something went wrong", retry: true });
    expect(errorCopy(503).retry).toBe(true);
  });

  it("falls back for other client errors", () => {
    expect(errorCopy(400)).toMatchObject({ title: "Request failed", retry: false });
  });
});
