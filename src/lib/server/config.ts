import * as v from "valibot";

export const DEFAULT_UPLOAD_MAX_BYTES = 50 * 1024 * 1024;
export const DEFAULT_DUPLICATE_DISTANCE = 6;
export const DEFAULT_OCR_TIMEOUT_MS = 60_000;
export const DEFAULT_CLIENT_IP_HEADER = "x-forwarded-for";
export const DEFAULT_MAX_PENDING_INVITES = 20;
export const DEFAULT_MAX_ITEMS_PER_USER = 100_000;
export const DEFAULT_MAX_STORAGE_BYTES = 50 * 1024 ** 3;
export const DEFAULT_RETRY_ALL_LIMIT = 50;
export const DEFAULT_MAX_TAGS_PER_USER = 10_000;
export const MIN_SECRET_LENGTH = 32;
export const MIN_SETUP_TOKEN_LENGTH = 16;
export const MIN_CREDENTIAL_LENGTH = 8;
export const EXAMPLE_CREDENTIALS = {
  databasePassword: ["magpie", "postgres", "password"],
  s3AccessKey: ["rustfsadmin", "minioadmin"],
  s3SecretKey: ["rustfsadmin", "minioadmin"],
} as const;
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

const databaseEntries = {
  DATABASE_URL: url("DATABASE_URL", ["postgres:", "postgresql:"]),
};

const DEFAULT_BACKUP_KEEP_DAYS = 14;

const workerEntries = {
  S3_ENDPOINT: url("S3_ENDPOINT", ["http:", "https:"]),
  S3_ACCESS_KEY: required("S3_ACCESS_KEY"),
  S3_SECRET_KEY: required("S3_SECRET_KEY"),
  S3_BUCKET: required("S3_BUCKET"),
  OCR_URL: v.optional(url("OCR_URL", ["http:", "https:"])),
  BACKUP_DIR: v.optional(
    v.pipe(
      v.string(),
      v.trim(),
      v.check((value) => value.startsWith("/"), "BACKUP_DIR must be an absolute path"),
    ),
  ),
  BACKUP_KEEP_DAYS: v.optional(positiveInt("BACKUP_KEEP_DAYS"), String(DEFAULT_BACKUP_KEEP_DAYS)),
  OCR_TIMEOUT_MS: v.optional(positiveInt("OCR_TIMEOUT_MS"), String(DEFAULT_OCR_TIMEOUT_MS)),
  DUPLICATE_MAX_DISTANCE: v.optional(
    v.pipe(
      v.string(),
      v.regex(/^\d+$/, "DUPLICATE_MAX_DISTANCE must be an integer from 0 to 64"),
      v.transform(Number),
      v.maxValue(64, "DUPLICATE_MAX_DISTANCE must be an integer from 0 to 64"),
    ),
    String(DEFAULT_DUPLICATE_DISTANCE),
  ),
};

const webEntries = {
  BETTER_AUTH_SECRET: required("BETTER_AUTH_SECRET"),
  ORIGIN: url("ORIGIN", ["http:", "https:"]),
  PASSKEY_RP_ID: required("PASSKEY_RP_ID"),
  UPLOAD_MAX_BYTES: v.optional(positiveInt("UPLOAD_MAX_BYTES"), String(DEFAULT_UPLOAD_MAX_BYTES)),
  BODY_SIZE_LIMIT: bodySizeLimit,
  PASSWORD_AUTH: v.optional(v.picklist(["on", "off"], "PASSWORD_AUTH must be on or off")),
  CLIENT_IP_HEADER: v.optional(
    v.pipe(
      v.string(),
      v.trim(),
      v.toLowerCase(),
      v.check(
        (value) => value === "none" || /^[a-z0-9-]+$/.test(value),
        "CLIENT_IP_HEADER must be a header name or none",
      ),
    ),
  ),
  SETUP_TOKEN: v.optional(
    v.pipe(
      v.string(),
      v.trim(),
      v.check(
        (value) => value === "" || value.length >= MIN_SETUP_TOKEN_LENGTH,
        `SETUP_TOKEN must be at least ${MIN_SETUP_TOKEN_LENGTH} characters`,
      ),
    ),
  ),
  MAX_PENDING_INVITES: v.optional(
    positiveInt("MAX_PENDING_INVITES"),
    String(DEFAULT_MAX_PENDING_INVITES),
  ),
  MAX_ITEMS_PER_USER: v.optional(
    positiveInt("MAX_ITEMS_PER_USER"),
    String(DEFAULT_MAX_ITEMS_PER_USER),
  ),
  MAX_STORAGE_BYTES_PER_USER: v.optional(
    positiveInt("MAX_STORAGE_BYTES_PER_USER"),
    String(DEFAULT_MAX_STORAGE_BYTES),
  ),
  MAX_TAGS_PER_USER: v.optional(
    positiveInt("MAX_TAGS_PER_USER"),
    String(DEFAULT_MAX_TAGS_PER_USER),
  ),
  RETRY_ALL_LIMIT: v.optional(positiveInt("RETRY_ALL_LIMIT"), String(DEFAULT_RETRY_ALL_LIMIT)),
  NODE_ENV: v.optional(v.string()),
};

const databaseSchema = v.object(databaseEntries);
const workerSchema = v.object({ ...databaseEntries, ...workerEntries });
const envSchema = v.object({ ...databaseEntries, ...workerEntries, ...webEntries });

export interface S3Config {
  endpoint: string;
  accessKey: string;
  secretKey: string;
  bucket: string;
}

export interface DatabaseConfig {
  databaseUrl: string;
}

export interface WorkerConfig extends DatabaseConfig {
  s3: S3Config;
  ocrUrl: string | undefined;
  backupDir: string | undefined;
  backupKeepDays: number;
  ocrTimeoutMs: number;
  duplicateMaxDistance: number;
}

export interface Config extends WorkerConfig {
  auth: {
    secret: string;
    origin: string;
    passkeyRpId: string;
    passwordAuth: boolean;
    clientIpHeader: string;
    setupToken: string | undefined;
  };
  uploadMaxBytes: number;
  bodySizeLimit: number;
  limits: {
    maxPendingInvites: number;
    maxItemsPerUser: number;
    maxStorageBytesPerUser: number;
    maxTagsPerUser: number;
    retryAllLimit: number;
  };
}

export class ConfigError extends Error {
  constructor(readonly problems: string[]) {
    super(`Invalid environment configuration:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
    this.name = "ConfigError";
  }
}

const knownExampleCredentials: readonly string[] = Object.values(EXAMPLE_CREDENTIALS).flat();

function isExampleCredential(value: string) {
  return knownExampleCredentials.includes(value.toLowerCase());
}

function databasePassword(databaseUrl: string) {
  let raw: string;
  try {
    raw = new URL(databaseUrl).password;
  } catch {
    return "";
  }
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export function databaseCredentialProblems(databaseUrl: string) {
  const password = databasePassword(databaseUrl);
  if (!password) return ["DATABASE_URL must include a password in production"];
  if (isExampleCredential(password)) {
    return ["DATABASE_URL still uses the example password from .env.example"];
  }
  if (password.length < MIN_CREDENTIAL_LENGTH) {
    return [`The DATABASE_URL password must be at least ${MIN_CREDENTIAL_LENGTH} characters`];
  }
  return [];
}

export function storageCredentialProblems({
  accessKey,
  secretKey,
}: {
  accessKey: string;
  secretKey: string;
}) {
  const problems: string[] = [];
  if (isExampleCredential(accessKey)) {
    problems.push("S3_ACCESS_KEY is still the example value from .env.example");
  }
  if (isExampleCredential(secretKey)) {
    problems.push("S3_SECRET_KEY is still the example value from .env.example");
  } else if (secretKey.length < MIN_CREDENTIAL_LENGTH) {
    problems.push(`S3_SECRET_KEY must be at least ${MIN_CREDENTIAL_LENGTH} characters`);
  }
  return problems;
}

type ProductionEnv = {
  NODE_ENV?: string;
  DATABASE_URL: string;
  S3_ACCESS_KEY?: string;
  S3_SECRET_KEY?: string;
  CLIENT_IP_HEADER?: string;
};

export function productionProblems(scope: "database" | "worker" | "web", e: ProductionEnv) {
  if (e.NODE_ENV !== "production") return [];
  const problems = databaseCredentialProblems(e.DATABASE_URL);
  if (scope === "database") return problems;
  problems.push(
    ...storageCredentialProblems({ accessKey: e.S3_ACCESS_KEY!, secretKey: e.S3_SECRET_KEY! }),
  );
  if (scope === "web" && e.CLIENT_IP_HEADER === undefined) {
    problems.push(
      "CLIENT_IP_HEADER is required in production: name the header your proxy sets (for example x-forwarded-for) or none",
    );
  }
  return problems;
}

export interface ParseOptions {
  allowInsecureSecret?: boolean;
}

function safeParse<TSchema extends v.GenericSchema>(
  schema: TSchema,
  env: Record<string, string | undefined>,
) {
  const result = v.safeParse(schema, env, { abortPipeEarly: true });
  if (!result.success) throw new ConfigError(result.issues.map((issue) => issue.message));
  return result.output;
}

export function parseDatabaseConfig(env: Record<string, string | undefined>): DatabaseConfig {
  const { DATABASE_URL } = safeParse(databaseSchema, env);
  const problems = productionProblems("database", { DATABASE_URL, NODE_ENV: env.NODE_ENV });
  if (problems.length > 0) throw new ConfigError(problems);
  return { databaseUrl: DATABASE_URL };
}

function toWorkerConfig(e: v.InferOutput<typeof workerSchema>): WorkerConfig {
  return {
    databaseUrl: e.DATABASE_URL,
    s3: {
      endpoint: e.S3_ENDPOINT,
      accessKey: e.S3_ACCESS_KEY,
      secretKey: e.S3_SECRET_KEY,
      bucket: e.S3_BUCKET,
    },
    ocrUrl: e.OCR_URL,
    backupDir: e.BACKUP_DIR || undefined,
    backupKeepDays: e.BACKUP_KEEP_DAYS,
    ocrTimeoutMs: e.OCR_TIMEOUT_MS,
    duplicateMaxDistance: e.DUPLICATE_MAX_DISTANCE,
  };
}

export function parseWorkerConfig(env: Record<string, string | undefined>): WorkerConfig {
  const parsed = safeParse(workerSchema, env);
  const problems = productionProblems("worker", { ...parsed, NODE_ENV: env.NODE_ENV });
  if (problems.length > 0) throw new ConfigError(problems);
  return toWorkerConfig(parsed);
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
    problems.push(...productionProblems("web", result.output));
    if (bodyLimit <= uploadMax) {
      problems.push(
        `BODY_SIZE_LIMIT (${bodyLimit}) must be larger than UPLOAD_MAX_BYTES (${uploadMax}) to leave room for multipart overhead`,
      );
    }
  }

  if (problems.length > 0 || !result.success) throw new ConfigError(problems);
  const e = result.output;
  return {
    ...toWorkerConfig(e),
    auth: {
      secret: e.BETTER_AUTH_SECRET,
      origin: e.ORIGIN,
      passkeyRpId: e.PASSKEY_RP_ID,
      passwordAuth: (e.PASSWORD_AUTH ?? (e.NODE_ENV === "production" ? "off" : "on")) === "on",
      clientIpHeader: e.CLIENT_IP_HEADER ?? DEFAULT_CLIENT_IP_HEADER,
      setupToken: e.SETUP_TOKEN || undefined,
    },
    uploadMaxBytes: e.UPLOAD_MAX_BYTES,
    bodySizeLimit: e.BODY_SIZE_LIMIT,
    limits: {
      maxPendingInvites: e.MAX_PENDING_INVITES,
      maxItemsPerUser: e.MAX_ITEMS_PER_USER,
      maxStorageBytesPerUser: e.MAX_STORAGE_BYTES_PER_USER,
      maxTagsPerUser: e.MAX_TAGS_PER_USER,
      retryAllLimit: e.RETRY_ALL_LIMIT,
    },
  };
}

let cached: Config | undefined;
let cachedWorker: WorkerConfig | undefined;
let cachedDatabase: DatabaseConfig | undefined;

export function getConfig(): Config {
  cached ??= parseConfig(process.env, { allowInsecureSecret: process.env.NODE_ENV === "test" });
  return cached;
}

export function getWorkerConfig(): WorkerConfig {
  cachedWorker ??= parseWorkerConfig(process.env);
  return cachedWorker;
}

export function getDatabaseConfig(): DatabaseConfig {
  cachedDatabase ??= parseDatabaseConfig(process.env);
  return cachedDatabase;
}

export function resetConfig() {
  cached = undefined;
  cachedWorker = undefined;
  cachedDatabase = undefined;
}
