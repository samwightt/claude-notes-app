import { S3Client, S3ServiceException } from "@aws-sdk/client-s3";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { StorageError } from "./errors";
import { createS3Storage } from "./s3";
import { createMemoryStorage } from "./test-helpers";

const text = (s: string) => new TextEncoder().encode(s);

describe("memory storage", () => {
  it("puts and gets an object with its metadata", async () => {
    const storage = createMemoryStorage();
    await storage.put("a/b.txt", text("hello"), "text/plain");
    const found = await storage.get("a/b.txt");
    expect(found?.contentType).toBe("text/plain");
    expect(found?.size).toBe(5);
    expect(await new Response(found!.body).text()).toBe("hello");
  });

  it("returns null for a missing key", async () => {
    expect(await createMemoryStorage().get("nope")).toBeNull();
  });

  it("deletes an object and tolerates deleting twice", async () => {
    const storage = createMemoryStorage();
    await storage.put("k", text("x"));
    await storage.delete("k");
    await storage.delete("k");
    expect(await storage.get("k")).toBeNull();
    expect(storage.keys()).toEqual([]);
  });

  it("reports whether an object exists", async () => {
    const storage = createMemoryStorage();
    expect(await storage.exists("k")).toBe(false);
    await storage.put("k", text("x"));
    expect(await storage.exists("k")).toBe(true);
  });
});

describe.skipIf(!process.env.S3_INTEGRATION)("s3 storage against RustFS", () => {
  it("round-trips an object", async () => {
    const storage = createS3Storage({
      endpoint: process.env.S3_ENDPOINT ?? "http://localhost:9000",
      accessKey: process.env.S3_ACCESS_KEY ?? "rustfsadmin",
      secretKey: process.env.S3_SECRET_KEY ?? "rustfsadmin",
      bucket: "magpie-test",
    });
    await storage.put("round/trip.txt", text("hi"), "text/plain");
    const found = await storage.get("round/trip.txt");
    expect(await new Response(found!.body).text()).toBe("hi");
    await storage.delete("round/trip.txt");
    expect(await storage.get("round/trip.txt")).toBeNull();
  });
});

function s3Error(name: string, status: number) {
  return new S3ServiceException({
    name,
    $fault: "client",
    $metadata: { httpStatusCode: status },
    message: name,
  });
}

function stubSend(handler: (commandName: string) => unknown) {
  const calls: string[] = [];
  vi.spyOn(S3Client.prototype, "send").mockImplementation((async (command: object) => {
    const name = command.constructor.name;
    calls.push(name);
    const result = handler(name);
    if (result instanceof Error) throw result;
    return result;
  }) as never);
  return calls;
}

const config = { endpoint: "http://x", accessKey: "a", secretKey: "b", bucket: "bkt" };

describe("s3 storage with a stubbed client", () => {
  afterEach(() => vi.restoreAllMocks());

  it("creates the bucket once when it is missing", async () => {
    let created = false;
    const calls = stubSend((name) => {
      if (name === "HeadBucketCommand" && !created) return s3Error("NotFound", 404);
      if (name === "CreateBucketCommand") created = true;
      return {};
    });
    const storage = createS3Storage(config);
    await storage.put("k", text("v"));
    await storage.delete("k");
    expect(calls.filter((c) => c === "CreateBucketCommand")).toHaveLength(1);
  });

  it("tolerates losing the bucket creation race", async () => {
    stubSend((name) => {
      if (name === "HeadBucketCommand") return s3Error("NotFound", 404);
      if (name === "CreateBucketCommand") return s3Error("BucketAlreadyOwnedByYou", 409);
      return {};
    });
    await expect(createS3Storage(config).put("k", text("v"))).resolves.toBeUndefined();
  });

  it("returns null for a missing key but throws for a missing bucket", async () => {
    let error = s3Error("NoSuchKey", 404);
    stubSend((name) => (name === "GetObjectCommand" ? error : {}));
    const storage = createS3Storage(config);
    expect(await storage.get("k")).toBeNull();
    error = s3Error("NoSuchBucket", 404);
    const failure = await storage.get("k").catch((e: unknown) => e);
    expect(failure).toBeInstanceOf(StorageError);
    expect((failure as StorageError).cause).toBe(error);
  });

  it("checks the bucket again after it disappears", async () => {
    let lost = false;
    const calls = stubSend((name) =>
      name === "PutObjectCommand" && lost ? s3Error("NoSuchBucket", 404) : {},
    );
    const storage = createS3Storage(config);
    await storage.put("k", text("v"));
    lost = true;
    await expect(storage.put("k", text("v"))).rejects.toBeInstanceOf(StorageError);
    lost = false;
    await storage.put("k", text("v"));
    expect(calls.filter((c) => c === "HeadBucketCommand")).toHaveLength(2);
  });

  it("returns null for a bare 404 and a NotFound error", async () => {
    let error = s3Error("Weird", 404);
    stubSend((name) => (name === "GetObjectCommand" ? error : {}));
    const storage = createS3Storage(config);
    expect(await storage.get("k")).toBeNull();
    error = s3Error("NotFound", 404);
    expect(await storage.get("k")).toBeNull();
  });

  it("checks existence with a HEAD request instead of reading the body", async () => {
    let error: Error | undefined;
    const calls = stubSend((name) => (name === "HeadObjectCommand" && error ? error : {}));
    const storage = createS3Storage(config);
    expect(await storage.exists("k")).toBe(true);
    error = s3Error("NotFound", 404);
    expect(await storage.exists("k")).toBe(false);
    error = s3Error("InternalError", 500);
    await expect(storage.exists("k")).rejects.toBeInstanceOf(StorageError);
    expect(calls).not.toContain("GetObjectCommand");
  });

  it("wraps broken storage in a StorageError that keeps the cause", async () => {
    const cause = s3Error("InternalError", 500);
    stubSend((name) => (name === "GetObjectCommand" ? cause : {}));
    const storage = createS3Storage(config);
    const failure = await storage.get("k").catch((e: unknown) => e);
    expect(failure).toBeInstanceOf(StorageError);
    expect((failure as StorageError).cause).toBe(cause);
    expect((failure as StorageError).name).toBe("StorageError");
  });

  it("wraps put and delete failures", async () => {
    stubSend((name) =>
      name === "PutObjectCommand" || name === "DeleteObjectCommand" ? new Error("boom") : {},
    );
    const storage = createS3Storage(config);
    await expect(storage.put("k", text("v"))).rejects.toBeInstanceOf(StorageError);
    await expect(storage.delete("k")).rejects.toBeInstanceOf(StorageError);
  });

  it("wraps a failed bucket setup", async () => {
    stubSend((name) => (name === "HeadBucketCommand" ? s3Error("InternalError", 500) : {}));
    await expect(createS3Storage(config).put("k", text("v"))).rejects.toBeInstanceOf(StorageError);
  });

  it("retries bucket setup after a failure", async () => {
    let failing = true;
    stubSend((name) =>
      name === "HeadBucketCommand" && failing ? s3Error("InternalError", 500) : {},
    );
    const storage = createS3Storage(config);
    await expect(storage.put("k", text("v"))).rejects.toBeInstanceOf(StorageError);
    failing = false;
    await expect(storage.put("k", text("v"))).resolves.toBeUndefined();
  });
});
