import { describe, expect, it } from "vite-plus/test";
import { createMemoryStorage } from "./memory";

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
});

describe.skipIf(!process.env.S3_INTEGRATION)("s3 storage against RustFS", () => {
  it("round-trips an object", async () => {
    const { createS3Storage } = await import("./s3");
    const storage = createS3Storage({
      endpoint: process.env.S3_ENDPOINT ?? "http://localhost:9000",
      accessKey: process.env.S3_ACCESS_KEY ?? "rustfsadmin",
      secretKey: process.env.S3_SECRET_KEY ?? "rustfsadmin",
      bucket: `magpie-test-${Date.now()}`,
    });
    await storage.put("round/trip.txt", text("hi"), "text/plain");
    const found = await storage.get("round/trip.txt");
    expect(await new Response(found!.body).text()).toBe("hi");
    await storage.delete("round/trip.txt");
    expect(await storage.get("round/trip.txt")).toBeNull();
  });
});
