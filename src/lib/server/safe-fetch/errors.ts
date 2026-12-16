export type FetchErrorCode =
  | "invalid_url"
  | "blocked_address"
  | "dns_failure"
  | "network"
  | "timeout"
  | "too_many_redirects"
  | "bad_redirect"
  | "too_large"
  | "bad_content_type"
  | "http_status";

const RETRYABLE: ReadonlySet<FetchErrorCode> = new Set(["dns_failure", "network", "timeout"]);

export class FetchError extends Error {
  readonly retryable: boolean;

  constructor(
    readonly code: FetchErrorCode,
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "FetchError";
    this.retryable =
      RETRYABLE.has(code) || (code === "http_status" && (status === 429 || (status ?? 0) >= 500));
  }
}
