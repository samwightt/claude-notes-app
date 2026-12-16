export type ErrorCopy = { title: string; message: string; retry: boolean };

export function errorCopy(status: number): ErrorCopy {
  if (status === 404) {
    return {
      title: "Not found",
      message: "That page or item doesn't exist, or it was moved.",
      retry: false,
    };
  }
  if (status === 401) {
    return { title: "Sign in required", message: "Sign in to continue.", retry: false };
  }
  if (status === 403) {
    return { title: "No access", message: "You don't have access to this.", retry: false };
  }
  if (status >= 500) {
    return {
      title: "Something went wrong",
      message: "The server hit a problem. Try again in a moment.",
      retry: true,
    };
  }
  return { title: "Request failed", message: "That request could not be completed.", retry: false };
}
