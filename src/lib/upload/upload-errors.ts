export type UploadFailure =
  | { kind: "http"; status: number }
  | { kind: "network" }
  | { kind: "aborted" }
  | { kind: "timeout" };

export const GENERIC_UPLOAD_ERROR = "Something went wrong. Try again.";

export function describeUploadFailure(failure: UploadFailure): string {
  switch (failure.kind) {
    case "network":
      return "Network problem. Check your connection and retry.";
    case "aborted":
      return "The upload was cancelled.";
    case "timeout":
      return "The upload timed out. Retry.";
    case "http":
      if (failure.status === 413) return "The file is too large.";
      if (failure.status === 415) return "This file type isn't supported.";
      if (failure.status === 401 || failure.status === 403)
        return "You're signed out. Sign in again.";
      if (failure.status >= 500) return "The server had a problem. Retry in a moment.";
      return GENERIC_UPLOAD_ERROR;
  }
}

export class UploadError extends Error {
  constructor(failure: UploadFailure) {
    super(describeUploadFailure(failure));
  }
}
