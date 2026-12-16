import { FetchError } from "../safe-fetch";

export const UNEXPECTED_ERROR = "Unexpected error. See the server log.";
export const UNREADABLE_IMAGE = "The image could not be read";

export function publicReason(error: unknown, fallback = UNEXPECTED_ERROR) {
  if (error instanceof FetchError)
    return error.code === "network" ? "Network error" : error.message;
  return fallback;
}
