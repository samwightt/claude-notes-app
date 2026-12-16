import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import {
  ConfigError,
  DEFAULT_UPLOAD_MAX_BYTES,
  PLACEHOLDER_SECRET,
  getConfig,
  getDatabaseConfig,
  getWorkerConfig,
  parseConfig,
  parseDatabaseConfig,
  parseWorkerConfig,
  resetConfig,
} from "./config";
import { stubConfigEnv, testEnv } from "./test-env";

function problems(
  env: Record<string, string | undefined>,
  options?: { allowInsecureSecret?: boolean },
) {
  try {
    parseConfig(env, options);
  } catch (error) {
    return (error as ConfigError).problems;
  }
  throw new Error("expected parseConfig to throw");
}

describe("parseConfig", () => {
  it("returns a typed config for valid values and defaults the upload limit", () => {
    expect(parseConfig(testEnv)).toEqual({
      databaseUrl: "postgres://example/db",
      s3: {
        endpoint: "http://localhost:9000",
        accessKey: "access",
        secretKey: "secret",
        bucket: "bucket",
      },
      ocrUrl: undefined,
      ocrTimeoutMs: 60_000,
      duplicateMaxDistance: 6,
      auth: {
        secret: testEnv.BETTER_AUTH_SECRET,
        origin: "http://localhost:5173",
        passkeyRpId: "localhost",
        passwordAuth: true,
        clientIpHeader: "x-forwarded-for",
      },
      uploadMaxBytes: DEFAULT_UPLOAD_MAX_BYTES,
      bodySizeLimit: 53477376,
    });
  });

  it("turns password sign-in on by default and off in production", () => {
    const { PASSWORD_AUTH: _, ...env } = testEnv;
    expect(parseConfig(env).auth.passwordAuth).toBe(true);
    expect(parseConfig({ ...env, NODE_ENV: "development" }).auth.passwordAuth).toBe(true);
    expect(parseConfig({ ...env, NODE_ENV: "production" }).auth.passwordAuth).toBe(false);
  });

  it("lets PASSWORD_AUTH override the default either way", () => {
    expect(
      parseConfig({ ...testEnv, NODE_ENV: "production", PASSWORD_AUTH: "on" }).auth.passwordAuth,
    ).toBe(true);
    expect(parseConfig({ ...testEnv, PASSWORD_AUTH: "off" }).auth.passwordAuth).toBe(false);
    expect(problems({ ...testEnv, PASSWORD_AUTH: "yes" })).toEqual([
      "PASSWORD_AUTH must be on or off",
    ]);
  });

  it("trusts x-forwarded-for for the client address unless told otherwise", () => {
    const { CLIENT_IP_HEADER: _, ...env } = testEnv;
    expect(parseConfig(env).auth.clientIpHeader).toBe("x-forwarded-for");
    expect(parseConfig({ ...env, CLIENT_IP_HEADER: " X-Real-IP " }).auth.clientIpHeader).toBe(
      "x-real-ip",
    );
    expect(parseConfig({ ...env, CLIENT_IP_HEADER: "none" }).auth.clientIpHeader).toBe("none");
    expect(problems({ ...env, CLIENT_IP_HEADER: "x forwarded" })).toEqual([
      "CLIENT_IP_HEADER must be a header name or none",
    ]);
  });

  it("requires CLIENT_IP_HEADER to be set explicitly in production", () => {
    const { CLIENT_IP_HEADER: _, ...env } = testEnv;
    expect(problems({ ...env, NODE_ENV: "production" })).toEqual([
      expect.stringContaining("CLIENT_IP_HEADER is required in production"),
    ]);
    expect(
      parseConfig({ ...env, NODE_ENV: "production", CLIENT_IP_HEADER: "none" }).auth.clientIpHeader,
    ).toBe("none");
    expect(
      parseConfig({ ...env, NODE_ENV: "production", CLIENT_IP_HEADER: "x-real-ip" }).auth
        .clientIpHeader,
    ).toBe("x-real-ip");
  });

  it("reads an explicit upload limit and accepts a suffixed body limit", () => {
    const config = parseConfig({ ...testEnv, UPLOAD_MAX_BYTES: "1000", BODY_SIZE_LIMIT: "2K" });
    expect(config.uploadMaxBytes).toBe(1000);
    expect(config.bodySizeLimit).toBe(2048);
  });

  it("accepts an Infinity body limit", () => {
    expect(parseConfig({ ...testEnv, BODY_SIZE_LIMIT: "Infinity" }).bodySizeLimit).toBe(Infinity);
  });

  it("reports all problems in one multi-line error message", () => {
    expect(() => parseConfig({})).toThrow(
      /^Invalid environment configuration:\n {2}- DATABASE_URL is required\n {2}- /,
    );
  });

  it("lists every missing variable in one error", () => {
    const list = problems({});
    expect(list).toHaveLength(9);
    expect(list.join("\n")).toContain("DATABASE_URL is required");
    expect(list.join("\n")).toContain("PASSKEY_RP_ID is required");
    expect(list).toContain("S3_BUCKET is required");
    expect(list).toContain("BODY_SIZE_LIMIT is required");
  });

  it("treats empty values as missing", () => {
    expect(problems({ ...testEnv, S3_BUCKET: "" })).toEqual(["S3_BUCKET is required"]);
  });

  it("rejects malformed URLs and wrong protocols", () => {
    expect(problems({ ...testEnv, DATABASE_URL: "not a url" })).toEqual([
      "DATABASE_URL must be a URL starting with postgres: or postgresql:",
    ]);
    expect(problems({ ...testEnv, S3_ENDPOINT: "ftp://host" })).toEqual([
      "S3_ENDPOINT must be a URL starting with http: or https:",
    ]);
    expect(problems({ ...testEnv, ORIGIN: "localhost:5173" })[0]).toContain("ORIGIN must be a URL");
  });

  it("rejects malformed numbers", () => {
    for (const bad of ["abc", "-5", "0", "1.5", "12MB"]) {
      expect(problems({ ...testEnv, UPLOAD_MAX_BYTES: bad })[0]).toContain("UPLOAD_MAX_BYTES");
    }
    for (const bad of ["abc", "0", "-1", "10T"]) {
      expect(problems({ ...testEnv, BODY_SIZE_LIMIT: bad })[0]).toContain("BODY_SIZE_LIMIT");
    }
  });

  it("rejects the placeholder secret", () => {
    expect(problems({ ...testEnv, BETTER_AUTH_SECRET: PLACEHOLDER_SECRET })).toEqual([
      "BETTER_AUTH_SECRET is still the placeholder from .env.example",
    ]);
  });

  it("rejects a secret shorter than 32 characters", () => {
    expect(problems({ ...testEnv, BETTER_AUTH_SECRET: "x".repeat(31) })).toEqual([
      "BETTER_AUTH_SECRET must be at least 32 characters",
    ]);
    expect(
      parseConfig({ ...testEnv, BETTER_AUTH_SECRET: "x".repeat(32) }).auth.secret,
    ).toHaveLength(32);
  });

  it("allows a weak secret only when explicitly permitted", () => {
    const env = { ...testEnv, BETTER_AUTH_SECRET: PLACEHOLDER_SECRET.slice(0, 10) };
    expect(parseConfig(env, { allowInsecureSecret: true }).auth.secret).toBe(
      env.BETTER_AUTH_SECRET,
    );
    expect(
      parseConfig(
        { ...testEnv, BETTER_AUTH_SECRET: PLACEHOLDER_SECRET },
        { allowInsecureSecret: true },
      ).auth.secret,
    ).toBe(PLACEHOLDER_SECRET);
  });

  it("requires BODY_SIZE_LIMIT to be larger than UPLOAD_MAX_BYTES", () => {
    const equal = problems({ ...testEnv, UPLOAD_MAX_BYTES: "1000", BODY_SIZE_LIMIT: "1000" });
    expect(equal).toHaveLength(1);
    expect(equal[0]).toContain(
      "BODY_SIZE_LIMIT (1000) must be larger than UPLOAD_MAX_BYTES (1000)",
    );
    expect(problems({ ...testEnv, UPLOAD_MAX_BYTES: "1000", BODY_SIZE_LIMIT: "999" })).toHaveLength(
      1,
    );
    expect(
      parseConfig({ ...testEnv, UPLOAD_MAX_BYTES: "1000", BODY_SIZE_LIMIT: "1001" }).bodySizeLimit,
    ).toBe(1001);
  });

  it("checks the body limit against the default upload limit", () => {
    expect(problems({ ...testEnv, BODY_SIZE_LIMIT: "1024" })[0]).toContain(
      "must be larger than UPLOAD_MAX_BYTES",
    );
  });
});

describe("parseConfig optional services", () => {
  it("reads and validates OCR_URL", () => {
    expect(parseConfig({ ...testEnv, OCR_URL: "http://ocr:8866" }).ocrUrl).toBe("http://ocr:8866");
    expect(problems({ ...testEnv, OCR_URL: "ocr" })[0]).toContain("OCR_URL must be a URL");
  });

  it("validates DUPLICATE_MAX_DISTANCE as an integer from 0 to 64", () => {
    expect(parseConfig({ ...testEnv, DUPLICATE_MAX_DISTANCE: "0" }).duplicateMaxDistance).toBe(0);
    expect(parseConfig({ ...testEnv, DUPLICATE_MAX_DISTANCE: "64" }).duplicateMaxDistance).toBe(64);
    for (const bad of ["abc", "-1", "65", "1.5", ""]) {
      expect(problems({ ...testEnv, DUPLICATE_MAX_DISTANCE: bad })[0]).toContain(
        "DUPLICATE_MAX_DISTANCE",
      );
    }
  });
});

describe("getConfig", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    resetConfig();
  });

  it("reads process.env once and caches the result", () => {
    stubConfigEnv();
    const first = getConfig();
    vi.stubEnv("DATABASE_URL", "postgres://other/db");
    expect(getConfig()).toBe(first);
    resetConfig();
    expect(getConfig().databaseUrl).toBe("postgres://other/db");
  });

  it("throws a ConfigError when the environment is incomplete", () => {
    stubConfigEnv();
    vi.stubEnv("ORIGIN", "");
    resetConfig();
    expect(() => getConfig()).toThrow(ConfigError);
  });

  it("allows a weak secret under test but rejects it elsewhere", () => {
    stubConfigEnv({ BETTER_AUTH_SECRET: PLACEHOLDER_SECRET });
    resetConfig();
    expect(getConfig().auth.secret).toBe(PLACEHOLDER_SECRET);
    vi.stubEnv("NODE_ENV", "production");
    resetConfig();
    expect(() => getConfig()).toThrow(/placeholder/);
  });
});

const databaseOnlyEnv = { DATABASE_URL: testEnv.DATABASE_URL };
const workerOnlyEnv = {
  DATABASE_URL: testEnv.DATABASE_URL,
  S3_ENDPOINT: testEnv.S3_ENDPOINT,
  S3_ACCESS_KEY: testEnv.S3_ACCESS_KEY,
  S3_SECRET_KEY: testEnv.S3_SECRET_KEY,
  S3_BUCKET: testEnv.S3_BUCKET,
};

function problemsOf(parse: () => unknown) {
  try {
    parse();
  } catch (error) {
    return (error as ConfigError).problems;
  }
  throw new Error("expected parse to throw");
}

describe("parseDatabaseConfig", () => {
  it("succeeds with only DATABASE_URL set", () => {
    expect(parseDatabaseConfig(databaseOnlyEnv)).toEqual({ databaseUrl: "postgres://example/db" });
  });

  it("reports only database problems", () => {
    expect(problemsOf(() => parseDatabaseConfig({}))).toEqual(["DATABASE_URL is required"]);
    expect(
      problemsOf(() => parseDatabaseConfig({ DATABASE_URL: "http://x", S3_BUCKET: "" })),
    ).toEqual(["DATABASE_URL must be a URL starting with postgres: or postgresql:"]);
  });
});

describe("parseWorkerConfig", () => {
  it("succeeds without any web-only variables", () => {
    expect(parseWorkerConfig(workerOnlyEnv)).toEqual({
      databaseUrl: "postgres://example/db",
      s3: {
        endpoint: "http://localhost:9000",
        accessKey: "access",
        secretKey: "secret",
        bucket: "bucket",
      },
      ocrUrl: undefined,
      ocrTimeoutMs: 60_000,
      duplicateMaxDistance: 6,
    });
  });

  it("lists every missing worker variable and none of the web ones", () => {
    expect(problemsOf(() => parseWorkerConfig({}))).toEqual([
      "DATABASE_URL is required",
      "S3_ENDPOINT is required",
      "S3_ACCESS_KEY is required",
      "S3_SECRET_KEY is required",
      "S3_BUCKET is required",
    ]);
  });

  it("validates OCR_URL and DUPLICATE_MAX_DISTANCE", () => {
    expect(parseWorkerConfig({ ...workerOnlyEnv, OCR_URL: "http://ocr:8866" }).ocrUrl).toBe(
      "http://ocr:8866",
    );
    expect(
      problemsOf(() => parseWorkerConfig({ ...workerOnlyEnv, DUPLICATE_MAX_DISTANCE: "99" })),
    ).toEqual(["DUPLICATE_MAX_DISTANCE must be an integer from 0 to 64"]);
  });

  it("defaults OCR_TIMEOUT_MS to 60 seconds and validates overrides", () => {
    expect(parseWorkerConfig(workerOnlyEnv).ocrTimeoutMs).toBe(60_000);
    expect(parseWorkerConfig({ ...workerOnlyEnv, OCR_TIMEOUT_MS: "5000" }).ocrTimeoutMs).toBe(5000);
    for (const bad of ["abc", "0", "-1", "1.5"]) {
      expect(
        problemsOf(() => parseWorkerConfig({ ...workerOnlyEnv, OCR_TIMEOUT_MS: bad }))[0],
      ).toContain("OCR_TIMEOUT_MS");
    }
  });

  it("ignores invalid web-only variables", () => {
    expect(
      parseWorkerConfig({ ...workerOnlyEnv, ORIGIN: "nope", BODY_SIZE_LIMIT: "x" }).databaseUrl,
    ).toBe("postgres://example/db");
  });
});

describe("getDatabaseConfig and getWorkerConfig", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    resetConfig();
  });

  it("work with a minimal environment and cache independently of getConfig", () => {
    vi.unstubAllEnvs();
    for (const [name, value] of Object.entries(workerOnlyEnv)) vi.stubEnv(name, value);
    for (const name of ["BETTER_AUTH_SECRET", "ORIGIN", "PASSKEY_RP_ID", "BODY_SIZE_LIMIT"]) {
      vi.stubEnv(name, "");
    }
    resetConfig();
    const database = getDatabaseConfig();
    expect(getDatabaseConfig()).toBe(database);
    const worker = getWorkerConfig();
    expect(getWorkerConfig()).toBe(worker);
    expect(worker.s3.bucket).toBe("bucket");
    expect(() => getConfig()).toThrow(ConfigError);
  });

  it("resetConfig clears the narrower caches", () => {
    stubConfigEnv();
    expect(getDatabaseConfig().databaseUrl).toBe("postgres://example/db");
    vi.stubEnv("DATABASE_URL", "postgres://other/db");
    resetConfig();
    expect(getDatabaseConfig().databaseUrl).toBe("postgres://other/db");
    expect(getWorkerConfig().databaseUrl).toBe("postgres://other/db");
  });
});
