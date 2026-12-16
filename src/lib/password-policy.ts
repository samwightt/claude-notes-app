import * as v from "valibot";

export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 128;
export const MIN_USERNAME_LENGTH = 3;
export const MAX_USERNAME_LENGTH = 30;

export const usernameSchema = v.pipe(
  v.string("Enter a username"),
  v.trim(),
  v.minLength(MIN_USERNAME_LENGTH, `Use at least ${MIN_USERNAME_LENGTH} characters`),
  v.maxLength(MAX_USERNAME_LENGTH, `Use at most ${MAX_USERNAME_LENGTH} characters`),
  v.regex(/^[a-zA-Z0-9_.-]+$/, "Use letters, numbers, dots, dashes and underscores"),
);

export const passwordSchema = v.pipe(
  v.string("Enter a password"),
  v.minLength(MIN_PASSWORD_LENGTH, `Use at least ${MIN_PASSWORD_LENGTH} characters`),
  v.maxLength(MAX_PASSWORD_LENGTH, `Use at most ${MAX_PASSWORD_LENGTH} characters`),
);

export const normalizeUsername = (username: string) => username.trim().toLowerCase();

export const genericSignInError = "Wrong username or password";
