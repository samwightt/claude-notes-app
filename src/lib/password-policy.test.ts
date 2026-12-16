import * as v from "valibot";
import { describe, expect, it } from "vite-plus/test";
import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  normalizeUsername,
  passwordSchema,
  usernameSchema,
} from "./password-policy";

const ok = (schema: v.GenericSchema, value: unknown) => v.safeParse(schema, value).success;

describe("password policy", () => {
  it("accepts passwords from 12 to 128 characters", () => {
    expect(ok(passwordSchema, "x".repeat(MIN_PASSWORD_LENGTH))).toBe(true);
    expect(ok(passwordSchema, "x".repeat(MAX_PASSWORD_LENGTH))).toBe(true);
    expect(ok(passwordSchema, "x".repeat(MIN_PASSWORD_LENGTH - 1))).toBe(false);
    expect(ok(passwordSchema, "x".repeat(MAX_PASSWORD_LENGTH + 1))).toBe(false);
    expect(ok(passwordSchema, 12)).toBe(false);
  });

  it("accepts simple usernames and rejects spaces, symbols and bad lengths", () => {
    for (const good of ["sam", "Sam_01", "a.b-c"]) expect(ok(usernameSchema, good)).toBe(true);
    for (const bad of ["ab", "a b", "sam!", "x".repeat(31), ""]) {
      expect(ok(usernameSchema, bad)).toBe(false);
    }
  });

  it("normalizes usernames by trimming and lowercasing", () => {
    expect(normalizeUsername("  SaM ")).toBe("sam");
  });
});
