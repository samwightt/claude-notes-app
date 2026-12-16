import * as v from "valibot";

export const DEFAULT_UPLOAD_MAX_BYTES = 50 * 1024 * 1024;
export const DEFAULT_DUPLICATE_DISTANCE = 6;
export const MIN_SECRET_LENGTH = 32;
export const PLACEHOLDER_SECRET = "change-me-to-a-long-random-string";

const required = (name: string) =>
  v.pipe(v.optional(v.string(), ""), v.minLength(1, `${name} is required`));

const url = (name: string, protocols: string[]) =>
  v.pipe(
    required(name),
    v.check(
      (value) => {
        try {
          return protocols.includes(new URL(value).protocol);
        } catch {
          return false;
        }
      },
      `${name} must be a URL starting with ${protocols.join(" or ")}`,
    ),
  );

const positiveInt = (name: string) =>
  v.pipe(
    v.string(),
    v.regex(/^\d+$/, `${name} must be a positive integer`),
    v.transform(Number),
    v.safeInteger(`${name} must be a positive integer`),
    v.minValue(1, `${name} must be a positive integer`),
  );

const BODY_LIMIT_UNITS: Record<string, number> = { "": 1, K: 1024, M: 1024 ** 2, G: 1024 ** 3 };

const bodySizeLimit = v.pipe(
  required("BODY_SIZE_LIMIT"),
  v.transform((value) => {
    if (value === "Infinity") return Infinity;
    const match = /^(\d+)([KMG]?)$/.exec(value);
    return match ? Number(match[1]) * BODY_LIMIT_UNITS[match[2]] : Number.NaN;
  }),
  v.check(
    (value) => !Number.isNaN(value) && value > 0,
    "BODY_SIZE_LIMIT must be a byte count, optionally suffixed K, M or G, or Infinity",
  ),
);

const envSchema = v.object({
  DATABASE_URL: url("DATABASE_URL", ["postgres:", "postgresql:"]),
  S3_ENDPOINT: url("S3_ENDPOINT", ["http:", "https:"]),
  S3_ACCESS_KEY: required("S3_ACCESS_KEY"),
  S3_SECRET_KEY: required("S3_SECRET_KEY"),
  S3_BUCKET: required("S3_BUCKET"),
  OCR_URL: v.optional(url("OCR_URL", ["http:", "https:"])),
  DUPLICATE_MAX_DISTANCE: v.optional(
    v.pipe(
      v.string(),
      v.regex(/^\d+$/, "DUPLICATE_MAX_DISTANCE must be an integer from 0 to 64"),
      v.transform(Number),
      v.maxValue(64, "DUPLICATE_MAX_DISTANCE must be an integer from 0 to 64"),
    ),
    String(DEFAULT_DUPLICATE_DISTANCE),
  ),
  BETTER_AUTH_SECRET: required("BETTER_AUTH_SECRET"),
  ORIGIN: url("ORIGIN", ["http:", "https:"]),
  PASSKEY_RP_ID: required("PASSKEY_RP_ID"),
  UPLOAD_MAX_BYTES: v.optional(positiveInt("UPLOAD_MAX_BYTES"), String(DEFAULT_UPLOAD_MAX_BYTES)),
  BODY_SIZE_LIMIT: bodySizeLimit,
});

export interface S3Config {
  endpoint: string;
  accessKey: string;
  secretKey: string;
  bucket: string;
}

export interface Config {
  databaseUrl: string;
  s3: S3Config;
  ocrUrl: string | undefined;
  duplicateMaxDistance: number;
  auth: { secret: string; origin: string; passkeyRpId: string };
  uploadMaxBytes: number;
  bodySizeLimit: number;
}

export class ConfigError extends Error {
  constructor(readonly problems: string[]) {
    super(`Invalid environment configuration:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
    this.name = "ConfigError";
  }
}

export interface ParseOptions {
  allowInsecureSecret?: boolean;
}

export function parseConfig(
  env: Record<string, string | undefined>,
  { allowInsecureSecret = false }: ParseOptions = {},
): Config {
  const result = v.safeParse(envSchema, env, { abortPipeEarly: true });
  const problems = result.success ? [] : result.issues.map((issue) => issue.message);

  if (result.success) {
    const {
      BETTER_AUTH_SECRET: secret,
      UPLOAD_MAX_BYTES: uploadMax,
      BODY_SIZE_LIMIT: bodyLimit,
    } = result.output;
    if (!allowInsecureSecret) {
      if (secret === PLACEHOLDER_SECRET) {
        problems.push("BETTER_AUTH_SECRET is still the placeholder from .env.example");
      } else if (secret.length < MIN_SECRET_LENGTH) {
        problems.push(`BETTER_AUTH_SECRET must be at least ${MIN_SECRET_LENGTH} characters`);
      }
    }
    if (bodyLimit <= uploadMax) {
      problems.push(
        `BODY_SIZE_LIMIT (${bodyLimit}) must be larger than UPLOAD_MAX_BYTES (${uploadMax}) to leave room for multipart overhead`,
      );
    }
  }

  if (problems.length > 0 || !result.success) throw new ConfigError(problems);
  const e = result.output;
  return {
    databaseUrl: e.DATABASE_URL,
    s3: {
      endpoint: e.S3_ENDPOINT,
      accessKey: e.S3_ACCESS_KEY,
      secretKey: e.S3_SECRET_KEY,
      bucket: e.S3_BUCKET,
    },
    ocrUrl: e.OCR_URL,
    duplicateMaxDistance: e.DUPLICATE_MAX_DISTANCE,
    auth: { secret: e.BETTER_AUTH_SECRET, origin: e.ORIGIN, passkeyRpId: e.PASSKEY_RP_ID },
    uploadMaxBytes: e.UPLOAD_MAX_BYTES,
    bodySizeLimit: e.BODY_SIZE_LIMIT,
  };
}

let cached: Config | undefined;

export function getConfig(): Config {
  cached ??= parseConfig(process.env, { allowInsecureSecret: process.env.NODE_ENV === "test" });
  return cached;
}

export function resetConfig() {
  cached = undefined;
}
