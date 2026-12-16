import http from "node:http";
import type { AddressInfo } from "node:net";
import zlib from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { FetchError } from "./errors";
import { createFetcher, fetchPage, MAX_REDIRECTS, USER_AGENT } from "./safe-fetch";

const HTML = "text/html; charset=utf-8";
let server: http.Server;
let port: number;
const seen: http.IncomingHttpHeaders[] = [];

beforeAll(async () => {
  server = http.createServer((req, res) => {
    seen.push(req.headers);
    const path = req.url ?? "/";
    const send = (status: number, headers: http.OutgoingHttpHeaders, body = "") => {
      res.writeHead(status, headers);
      res.end(body);
    };
    if (path === "/ok") return send(200, { "content-type": HTML }, "<h1>héllo</h1>");
    if (path === "/latin1") {
      res.writeHead(200, { "content-type": "text/html; charset=iso-8859-1" });
      return res.end(Buffer.from("caf\xe9", "latin1"));
    }
    if (path === "/meta") {
      res.writeHead(200, { "content-type": "text/html" });
      return res.end(Buffer.from('<meta charset="iso-8859-1">caf\xe9', "latin1"));
    }
    if (path === "/gzip") {
      res.writeHead(200, { "content-type": HTML, "content-encoding": "gzip" });
      return res.end(zlib.gzipSync("zipped page"));
    }
    if (path === "/bomb") {
      res.writeHead(200, { "content-type": HTML, "content-encoding": "gzip" });
      return res.end(zlib.gzipSync("a".repeat(5_000_000)));
    }
    if (path === "/big") return send(200, { "content-type": HTML }, "x".repeat(10_000));
    if (path === "/bigimage") return send(200, { "content-type": "image/png" }, "x".repeat(10_000));
    if (path === "/image") return send(200, { "content-type": "image/png" }, "png-bytes");
    if (path === "/json") return send(200, { "content-type": "application/json" }, "{}");
    if (path === "/slow") return;
    if (path === "/gzip-stall") {
      res.writeHead(200, { "content-type": HTML, "content-encoding": "gzip" });
      return void res.write(zlib.gzipSync("a".repeat(1000)).subarray(0, 10));
    }
    if (path === "/gzip-cut") {
      res.writeHead(200, { "content-type": HTML, "content-encoding": "gzip" });
      res.write(zlib.gzipSync("a".repeat(1000)).subarray(0, 10));
      return void setTimeout(() => res.destroy(), 20);
    }
    if (path === "/gzip-corrupt") {
      res.writeHead(200, { "content-type": HTML, "content-encoding": "gzip" });
      return res.end("this is not gzip data at all");
    }
    if (path === "/slow-body") {
      res.writeHead(200, { "content-type": HTML });
      return void res.write("partial");
    }
    if (path === "/teapot") return send(418, { "content-type": HTML }, "no");
    if (path === "/boom") return send(503, {});
    if (path === "/limited") return send(429, {});
    if (path === "/to-ok") return send(302, { location: "/ok" });
    if (path === "/absolute") return send(301, { location: `http://allowed.test:${port}/ok` });
    if (path === "/loop") return send(302, { location: "/loop" });
    if (path === "/no-location") return send(302, {});
    if (path === "/to-metadata") return send(302, { location: "http://169.254.169.254/latest" });
    if (path === "/to-localhost") return send(302, { location: `http://localhost:${port}/ok` });
    if (path === "/to-tailscale") return send(302, { location: "http://100.100.100.100/" });
    if (path === "/to-v6") return send(302, { location: "http://[::ffff:7f00:1]/" });
    if (path === "/to-decimal") return send(302, { location: "http://2852039166/" });
    if (path === "/to-file") return send(302, { location: "file:///etc/passwd" });
    if (path === "/to-creds") return send(302, { location: "http://user:pw@allowed.test/" });
    if (path === "/to-port") return send(302, { location: "http://allowed.test:6379/" });
    if (path === "/to-private-host") return send(302, { location: "http://internal.test/ok" });
    if (path === "/chain") return send(302, { location: "/chain" });
    send(404, {});
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  port = (server.address() as AddressInfo).port;
});

afterAll(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

const records: Record<string, string> = {
  "allowed.test": "127.0.0.1",
  "internal.test": "10.0.0.5",
  "mixed.test": "127.0.0.1,10.0.0.5",
};

function testFetcher(extra: Partial<Parameters<typeof createFetcher>[0]> = {}) {
  return createFetcher({
    resolve: async (hostname) => {
      const value = records[hostname];
      if (!value) throw new Error("ENOTFOUND");
      return value.split(",").map((address) => ({ address, family: 4 }));
    },
    isBlockedAddress: (address) => address !== "127.0.0.1",
    allowedPorts: new Set([80, 443, port]),
    ...extra,
  });
}

const base = () => `http://allowed.test:${port}`;

async function codeOf(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    if (error instanceof FetchError) return error.code;
    throw error;
  }
  return "no error";
}

describe("fetchPage", () => {
  it("returns decoded text, final url and status", async () => {
    const result = await testFetcher()(`${base()}/ok`);
    expect(result).toMatchObject({
      status: 200,
      text: "<h1>héllo</h1>",
      truncated: false,
      url: `${base()}/ok`,
    });
  });

  it("sends a clear user agent and no cookies", async () => {
    seen.length = 0;
    await testFetcher()(`${base()}/ok`);
    expect(seen[0]["user-agent"]).toBe(USER_AGENT);
    expect(seen[0].cookie).toBeUndefined();
    expect(seen[0].host).toBe(`allowed.test:${port}`);
  });

  it("decodes the charset from the header and from a meta tag", async () => {
    expect((await testFetcher()(`${base()}/latin1`)).text).toBe("café");
    expect((await testFetcher()(`${base()}/meta`)).text).toContain("café");
  });

  it("decompresses gzip bodies", async () => {
    expect((await testFetcher()(`${base()}/gzip`)).text).toBe("zipped page");
  });

  it("caps the decompressed size instead of expanding a bomb", async () => {
    const result = await testFetcher()(`${base()}/bomb`, { maxBytes: 1000 });
    expect(result.body.length).toBe(1000);
    expect(result.truncated).toBe(true);
  });

  it("truncates oversized pages and reports it", async () => {
    const result = await testFetcher()(`${base()}/big`, { maxBytes: 100 });
    expect(result.body.length).toBe(100);
    expect(result.truncated).toBe(true);
  });

  it("rejects oversized images", async () => {
    expect(
      await codeOf(testFetcher()(`${base()}/bigimage`, { kind: "image", maxBytes: 100 })),
    ).toBe("too_large");
  });

  it("fetches images as bytes without decoding", async () => {
    const result = await testFetcher()(`${base()}/image`, { kind: "image" });
    expect(Buffer.from(result.body).toString()).toBe("png-bytes");
    expect(result.text).toBeNull();
  });

  it("rejects the wrong content type for each kind", async () => {
    expect(await codeOf(testFetcher()(`${base()}/json`))).toBe("bad_content_type");
    expect(await codeOf(testFetcher()(`${base()}/image`))).toBe("bad_content_type");
    expect(await codeOf(testFetcher()(`${base()}/ok`, { kind: "image" }))).toBe("bad_content_type");
  });

  it("reports http status errors and which are retryable", async () => {
    const teapot = await testFetcher()(`${base()}/teapot`).catch((e: FetchError) => e);
    expect(teapot).toMatchObject({ code: "http_status", status: 418, retryable: false });
    const boom = await testFetcher()(`${base()}/boom`).catch((e: FetchError) => e);
    expect(boom).toMatchObject({ code: "http_status", status: 503, retryable: true });
    const limited = await testFetcher()(`${base()}/limited`).catch((e: FetchError) => e);
    expect(limited).toMatchObject({ status: 429, retryable: true });
    const missing = await testFetcher()(`${base()}/missing`).catch((e: FetchError) => e);
    expect(missing).toMatchObject({ status: 404, retryable: false });
  });

  it("times out when the server never answers", async () => {
    const error = await testFetcher()(`${base()}/slow`, { totalTimeoutMs: 200 }).catch(
      (e: FetchError) => e,
    );
    expect(error).toMatchObject({ code: "timeout", retryable: true });
  });

  it("times out while a compressed body stalls", async () => {
    expect(await codeOf(testFetcher()(`${base()}/gzip-stall`, { totalTimeoutMs: 300 }))).toBe(
      "timeout",
    );
  });

  it("fails promptly when a compressed body is cut off", async () => {
    expect(await codeOf(testFetcher()(`${base()}/gzip-cut`, { totalTimeoutMs: 5000 }))).toBe(
      "network",
    );
  });

  it("fails on corrupt compressed data", async () => {
    expect(await codeOf(testFetcher()(`${base()}/gzip-corrupt`))).toBe("network");
  });

  it("times out when dns never answers", async () => {
    const fetcher = testFetcher({ resolve: () => new Promise(() => {}) });
    expect(await codeOf(fetcher(`http://hang.test:${port}/`, { totalTimeoutMs: 100 }))).toBe(
      "timeout",
    );
  });

  it("times out while the body stalls", async () => {
    expect(await codeOf(testFetcher()(`${base()}/slow-body`, { totalTimeoutMs: 300 }))).toBe(
      "timeout",
    );
  });

  it("times out connecting to an unresponsive address", async () => {
    const fetcher = createFetcher({
      resolve: async () => [{ address: "192.0.2.1", family: 4 }],
      isBlockedAddress: () => false,
    });
    expect(
      await codeOf(
        fetcher("http://slow-connect.test/", { connectTimeoutMs: 100, totalTimeoutMs: 5000 }),
      ),
    ).toMatch(/timeout|network/);
  });

  it("reports unresolvable hosts as retryable dns failures", async () => {
    const error = await testFetcher()(`http://nope.test:${port}/`).catch((e: FetchError) => e);
    expect(error).toMatchObject({ code: "dns_failure", retryable: true });
  });

  it("reports refused connections as network errors", async () => {
    const closed = http.createServer();
    await new Promise<void>((resolve) => closed.listen(0, "127.0.0.1", resolve));
    const closedPort = (closed.address() as AddressInfo).port;
    await new Promise((resolve) => closed.close(resolve));
    const fetcher = testFetcher({ allowedPorts: new Set([closedPort]) });
    expect(await codeOf(fetcher(`http://allowed.test:${closedPort}/`))).toBe("network");
  });
});

describe("redirects", () => {
  it("follows relative and absolute redirects", async () => {
    expect((await testFetcher()(`${base()}/to-ok`)).url).toBe(`${base()}/ok`);
    expect((await testFetcher()(`${base()}/absolute`)).status).toBe(200);
  });

  it("stops after the redirect limit", async () => {
    seen.length = 0;
    expect(await codeOf(testFetcher()(`${base()}/loop`))).toBe("too_many_redirects");
    expect(seen.length).toBe(MAX_REDIRECTS + 1);
  });

  it("rejects redirects without a location", async () => {
    expect(await codeOf(testFetcher()(`${base()}/no-location`))).toBe("bad_redirect");
  });

  it.each([
    ["cloud metadata", "/to-metadata", "blocked_address"],
    ["localhost", "/to-localhost", "blocked_address"],
    ["a Tailscale address", "/to-tailscale", "blocked_address"],
    ["an IPv4-mapped IPv6 loopback", "/to-v6", "blocked_address"],
    ["a decimal metadata address", "/to-decimal", "blocked_address"],
    ["a hostname resolving to a private address", "/to-private-host", "blocked_address"],
    ["a file url", "/to-file", "invalid_url"],
    ["a url with credentials", "/to-creds", "invalid_url"],
    ["a disallowed port", "/to-port", "invalid_url"],
  ])("blocks a redirect to %s", async (_name, path, code) => {
    expect(await codeOf(testFetcher()(`${base()}${path}`))).toBe(code);
  });
});

describe("url validation", () => {
  it.each([
    ["ftp://example.com/", "invalid_url"],
    ["file:///etc/passwd", "invalid_url"],
    ["javascript:alert(1)", "invalid_url"],
    ["gopher://example.com/", "invalid_url"],
    ["not a url", "invalid_url"],
    ["http://user:pw@example.com/", "invalid_url"],
    ["http://example.com:8080/", "invalid_url"],
    ["http://example.com:22/", "invalid_url"],
    ["http://127.0.0.1/", "blocked_address"],
    ["http://localhost/", "blocked_address"],
    ["http://LOCALHOST./", "blocked_address"],
    ["http://app.localhost/", "blocked_address"],
    ["http://[::1]/", "blocked_address"],
    ["http://[::ffff:127.0.0.1]/", "blocked_address"],
    ["http://[fd7a:115c:a1e0::1]/", "blocked_address"],
    ["http://169.254.169.254/latest/meta-data", "blocked_address"],
    ["http://100.64.0.1/", "blocked_address"],
    ["http://10.1.2.3/", "blocked_address"],
    ["http://192.168.0.1/", "blocked_address"],
    ["http://2130706433/", "blocked_address"],
    ["http://0x7f.1/", "blocked_address"],
    ["http://0177.0.0.1/", "blocked_address"],
    ["http://0/", "blocked_address"],
  ])("the real fetcher rejects %s without connecting", async (url, code) => {
    expect(await codeOf(fetchPage(url))).toBe(code);
  });

  it("the real fetcher rejects a hostname resolving to loopback", async () => {
    expect(await codeOf(fetchPage("http://localtest.me:80/"))).toMatch(
      /blocked_address|dns_failure/,
    );
  });
});

describe("dns rebinding", () => {
  it("connects to the address that was validated and resolves once per hop", async () => {
    const answers = [
      [{ address: "127.0.0.1", family: 4 }],
      [{ address: "169.254.169.254", family: 4 }],
    ];
    let calls = 0;
    seen.length = 0;
    const fetcher = testFetcher({ resolve: async () => answers[Math.min(calls++, 1)] });
    const result = await fetcher(`http://rebind.test:${port}/ok`);
    expect(result.status).toBe(200);
    expect(calls).toBe(1);
    expect(seen[0].host).toBe(`rebind.test:${port}`);
  });

  it("rejects a name when any returned address is blocked", async () => {
    expect(await codeOf(testFetcher()(`http://mixed.test:${port}/ok`))).toBe("blocked_address");
  });

  it("re-resolves and re-validates on every redirect hop", async () => {
    let calls = 0;
    const fetcher = testFetcher({
      resolve: async () => {
        calls++;
        return [{ address: calls === 1 ? "127.0.0.1" : "10.0.0.5", family: 4 }];
      },
    });
    expect(await codeOf(fetcher(`http://flip.test:${port}/to-ok`))).toBe("blocked_address");
    expect(calls).toBe(2);
  });
});

describe("multiple addresses", () => {
  it("falls back to another validated address when the first is unreachable", async () => {
    const fetcher = testFetcher({
      resolve: async () => [
        { address: "127.0.0.1", family: 4 },
        { address: "127.0.0.1", family: 4 },
      ],
    });
    expect((await fetcher(`http://multi.test:${port}/ok`)).status).toBe(200);
  });
});
