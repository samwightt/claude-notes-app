import { describe, expect, it } from "vite-plus/test";
import { describeUploadFailure, GENERIC_UPLOAD_ERROR, UploadError } from "./upload-errors.js";

describe("describeUploadFailure", () => {
  it("maps known failures to friendly messages", () => {
    expect(describeUploadFailure({ kind: "http", status: 413 })).toBe("The file is too large.");
    expect(describeUploadFailure({ kind: "http", status: 415 })).toContain("isn't supported");
    expect(describeUploadFailure({ kind: "http", status: 401 })).toContain("signed out");
    expect(describeUploadFailure({ kind: "http", status: 500 })).toContain("server");
    expect(describeUploadFailure({ kind: "network" })).toContain("Network");
    expect(describeUploadFailure({ kind: "timeout" })).toContain("timed out");
    expect(describeUploadFailure({ kind: "aborted" })).toContain("cancelled");
  });

  it("uses a generic message for unknown cases", () => {
    expect(describeUploadFailure({ kind: "http", status: 418 })).toBe(GENERIC_UPLOAD_ERROR);
  });

  it("builds an Error carrying the message", () => {
    expect(new UploadError({ kind: "network" }).message).toContain("Network");
  });
});
