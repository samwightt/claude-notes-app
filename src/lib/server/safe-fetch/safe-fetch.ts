import { lookup as dnsLookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";
import { pipeline, type Readable } from "node:stream";
import zlib from "node:zlib";
import { isBlockedAddress, isBlockedHostname } from "./addresses";
import { FetchError } from "./errors";

export const MAX_REDIRECTS = 5;
export const DEFAULT_CONNECT_TIMEOUT_MS = 5_000;
export const DEFAULT_TOTAL_TIMEOUT_MS = 15_000;
export const MAX_HTML_BYTES = 2 * 1024 * 1024;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const USER_AGENT = "Magpie/1.0 (link preview fetcher)";

export type FetchKind = "page" | "image";

export type FetchOptions = {
  kind?: FetchKind;
  maxBytes?: number;
  connectTimeoutMs?: number;
  totalTimeoutMs?: number;
};

export type FetchResult = {
  url: string;
  status: number;
  contentType: string;
  body: Uint8Array;
  text: string | null;
  truncated: boolean;
};

export type Resolver = (hostname: string) => Promise<{ address: string; family: number }[]>;

export type FetcherDeps = {
  resolve: Resolver;
  isBlockedAddress: (address: string) => boolean;
  allowedPorts: ReadonlySet<number>;
};

const defaultDeps: FetcherDeps = {
  resolve: (hostname) => dnsLookup(hostname, { all: true, verbatim: true }),
  isBlockedAddress,
  allowedPorts: new Set([80, 443]),
};

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const PAGE_TYPES = ["text/html", "application/xhtml+xml"];

function parseUrl(raw: string, deps: FetcherDeps) {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new FetchError("invalid_url", "Not a valid URL");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new FetchError("invalid_url", `Unsupported scheme ${url.protocol}`);
  }
  if (url.username || url.password) {
    throw new FetchError("invalid_url", "URLs with credentials are not allowed");
  }
  const port = url.port ? Number(url.port) : url.protocol === "https:" ? 443 : 80;
  if (!deps.allowedPorts.has(port)) {
    throw new FetchError("invalid_url", `Port ${port} is not allowed`);
  }
  return url;
}

type Target = { address: string; family: number };

function raceSignal<T>(promise: Promise<T>, signal: AbortSignal) {
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new FetchError("timeout", "Request timed out"));
    if (signal.aborted) return onAbort();
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
  });
}

async function resolveSafely(url: URL, deps: FetcherDeps, signal: AbortSignal): Promise<Target[]> {
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  if (isBlockedHostname(hostname)) throw new FetchError("blocked_address", "Blocked hostname");
  if (isIP(hostname)) {
    if (deps.isBlockedAddress(hostname)) {
      throw new FetchError("blocked_address", "Blocked address");
    }
    return [{ address: hostname, family: isIP(hostname) }];
  }
  let addresses: Target[];
  try {
    addresses = await raceSignal(deps.resolve(hostname), signal);
  } catch (error) {
    if (error instanceof FetchError) throw error;
    throw new FetchError("dns_failure", `Could not resolve ${hostname}`);
  }
  if (addresses.length === 0) throw new FetchError("dns_failure", `No addresses for ${hostname}`);
  if (addresses.some((entry) => deps.isBlockedAddress(entry.address))) {
    throw new FetchError("blocked_address", "Hostname resolves to a blocked address");
  }
  return addresses;
}

function decodeWith(
  response: http.IncomingMessage,
  decoder: zlib.Gunzip | zlib.Inflate | zlib.BrotliDecompress,
) {
  pipeline(response, decoder, () => {});
  return decoder;
}

function decoderFor(response: http.IncomingMessage): Readable {
  const encoding = String(response.headers["content-encoding"] ?? "")
    .trim()
    .toLowerCase();
  if (encoding === "gzip" || encoding === "x-gzip")
    return decodeWith(response, zlib.createGunzip());
  if (encoding === "deflate") return decodeWith(response, zlib.createInflate());
  if (encoding === "br") return decodeWith(response, zlib.createBrotliDecompress());
  if (encoding && encoding !== "identity") {
    throw new FetchError("bad_content_type", `Unsupported content encoding ${encoding}`);
  }
  return response;
}

async function readCapped(stream: Readable, cap: number, signal: AbortSignal) {
  const chunks: Buffer[] = [];
  let size = 0;
  let truncated = false;
  const onAbort = () => stream.destroy(new FetchError("timeout", "Request timed out"));
  if (signal.aborted) onAbort();
  signal.addEventListener("abort", onAbort, { once: true });
  try {
    for await (const chunk of stream) {
      const buffer = chunk as Buffer;
      if (size + buffer.length > cap) {
        chunks.push(buffer.subarray(0, cap - size));
        size = cap;
        truncated = true;
        break;
      }
      chunks.push(buffer);
      size += buffer.length;
    }
  } finally {
    signal.removeEventListener("abort", onAbort);
    stream.destroy();
  }
  return { body: Buffer.concat(chunks), truncated };
}

type Hop = { response: http.IncomingMessage; request: http.ClientRequest };

function requestOnce(
  url: URL,
  targets: Target[],
  kind: FetchKind,
  connectTimeoutMs: number,
  signal: AbortSignal,
): Promise<Hop> {
  return new Promise((resolve, reject) => {
    const transport = url.protocol === "https:" ? https : http;
    const request = transport.request(
      url,
      {
        method: "GET",
        lookup: (_host, options, callback) => {
          if ((options as { all?: boolean }).all) {
            (callback as (err: null, all: Target[]) => void)(null, targets);
          } else {
            callback(null, targets[0].address, targets[0].family);
          }
        },
        headers: {
          "user-agent": USER_AGENT,
          accept: kind === "image" ? "image/*" : "text/html,application/xhtml+xml",
          "accept-encoding": "gzip, deflate, br",
        },
        agent: false,
        signal,
      },
      (response) => resolve({ response, request }),
    );
    const connectTimer = setTimeout(
      () => request.destroy(new FetchError("timeout", "Connect timed out")),
      connectTimeoutMs,
    );
    request.once("socket", (socket) => {
      if (!socket.connecting) return clearTimeout(connectTimer);
      socket.once("connect", () => clearTimeout(connectTimer));
    });
    request.once("error", (error) => {
      clearTimeout(connectTimer);
      reject(error);
    });
    request.once("close", () => clearTimeout(connectTimer));
    request.end();
  });
}

function charsetOf(contentType: string, body: Uint8Array) {
  const header = /charset\s*=\s*["']?([\w-]+)/i.exec(contentType)?.[1];
  const sniffed = header
    ? undefined
    : /<meta[^>]+charset\s*=\s*["']?([\w-]+)/i.exec(
        Buffer.from(body.subarray(0, 2048)).toString("latin1"),
      )?.[1];
  return header ?? sniffed ?? "utf-8";
}

function decode(contentType: string, body: Uint8Array) {
  try {
    return new TextDecoder(charsetOf(contentType, body)).decode(body);
  } catch {
    return new TextDecoder("utf-8").decode(body);
  }
}

function acceptable(kind: FetchKind, contentType: string) {
  const type = contentType.split(";")[0].trim().toLowerCase();
  return kind === "image" ? type.startsWith("image/") : PAGE_TYPES.includes(type);
}

export function createFetcher(overrides: Partial<FetcherDeps> = {}) {
  const deps: FetcherDeps = { ...defaultDeps, ...overrides };

  return async function fetchPage(
    rawUrl: string,
    options: FetchOptions = {},
  ): Promise<FetchResult> {
    const kind = options.kind ?? "page";
    const cap = options.maxBytes ?? (kind === "image" ? MAX_IMAGE_BYTES : MAX_HTML_BYTES);
    const connectTimeoutMs = options.connectTimeoutMs ?? DEFAULT_CONNECT_TIMEOUT_MS;
    const totalTimeoutMs = options.totalTimeoutMs ?? DEFAULT_TOTAL_TIMEOUT_MS;
    const signal = AbortSignal.timeout(totalTimeoutMs);

    let active: http.ClientRequest | undefined;
    try {
      let url = parseUrl(rawUrl, deps);
      for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
        const targets = await resolveSafely(url, deps, signal);
        const { response, request } = await requestOnce(
          url,
          targets,
          kind,
          connectTimeoutMs,
          signal,
        );
        active = request;
        const status = response.statusCode ?? 0;

        if (REDIRECT_STATUSES.has(status)) {
          const location = response.headers.location;
          request.destroy();
          if (!location)
            throw new FetchError("bad_redirect", "Redirect without a Location", status);
          if (hop === MAX_REDIRECTS) {
            throw new FetchError("too_many_redirects", `More than ${MAX_REDIRECTS} redirects`);
          }
          try {
            url = parseUrl(new URL(location, url).href, deps);
          } catch (error) {
            if (error instanceof FetchError) throw error;
            throw new FetchError("bad_redirect", "Invalid redirect target", status);
          }
          continue;
        }

        if (status < 200 || status >= 300) {
          request.destroy();
          throw new FetchError("http_status", `HTTP ${status}`, status);
        }
        const contentType = String(response.headers["content-type"] ?? "");
        if (!acceptable(kind, contentType)) {
          request.destroy();
          throw new FetchError("bad_content_type", `Unexpected content type ${contentType}`);
        }
        const declared = Number(response.headers["content-length"]);
        const compressed = Boolean(response.headers["content-encoding"]);
        if (kind === "image" && !compressed && declared > cap) {
          request.destroy();
          throw new FetchError("too_large", "Response exceeds the size limit");
        }

        const { body, truncated } = await readCapped(decoderFor(response), cap, signal);
        request.destroy();
        if (truncated && kind === "image") {
          throw new FetchError("too_large", "Response exceeds the size limit");
        }
        return {
          url: url.href,
          status,
          contentType,
          body,
          text: kind === "page" ? decode(contentType, body) : null,
          truncated,
        };
      }
      throw new FetchError("too_many_redirects", `More than ${MAX_REDIRECTS} redirects`);
    } catch (error) {
      if (error instanceof FetchError) throw error;
      if (signal.aborted) throw new FetchError("timeout", "Request timed out");
      const cause = (error as { cause?: unknown }).cause;
      if (cause instanceof FetchError) throw cause;
      throw new FetchError("network", error instanceof Error ? error.message : "Network error");
    } finally {
      active?.destroy();
    }
  };
}

export const fetchPage = createFetcher();
