import { describe, expect, it } from "vite-plus/test";
import { FetchError } from "../safe-fetch";
import { StorageError } from "../storage/errors";
import { publicReason, UNEXPECTED_ERROR } from "./public-error";

describe("publicReason", () => {
  it("keeps the message of a fetch error", () => {
    expect(publicReason(new FetchError("http_status", "HTTP 404", 404))).toBe("HTTP 404");
  });

  it("hides the detail of a network error", () => {
    expect(publicReason(new FetchError("network", "connect ECONNREFUSED 10.0.0.5:443"))).toBe(
      "Network error",
    );
  });

  it("hides storage and unknown errors", () => {
    expect(
      publicReason(new StorageError("Storage request failed: http://storage:9000/bucket")),
    ).toBe(UNEXPECTED_ERROR);
    expect(publicReason("postgres://user:pw@db/app")).toBe(UNEXPECTED_ERROR);
  });

  it("uses the given fallback", () => {
    expect(publicReason(new Error("x"), "Could not read it")).toBe("Could not read it");
  });
});
