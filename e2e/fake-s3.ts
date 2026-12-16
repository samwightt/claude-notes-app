import { createServer } from "node:http";

const objects = new Map<string, { body: Buffer; contentType: string }>();

createServer((req, res) => {
  const chunks: Buffer[] = [];
  req.on("data", (chunk: Buffer) => chunks.push(chunk));
  req.on("end", () => {
    const path = decodeURIComponent((req.url ?? "/").split("?")[0]);
    const isBucket = path.split("/").filter(Boolean).length <= 1;
    if (isBucket) return void res.writeHead(200).end();
    if (req.method === "PUT") {
      objects.set(path, {
        body: Buffer.concat(chunks),
        contentType: req.headers["content-type"] ?? "application/octet-stream",
      });
      return void res.writeHead(200, { ETag: '"fake"' }).end();
    }
    if (req.method === "DELETE") {
      objects.delete(path);
      return void res.writeHead(204).end();
    }
    const found = objects.get(path);
    if (!found) {
      return void res
        .writeHead(404, { "content-type": "application/xml" })
        .end("<Error><Code>NoSuchKey</Code></Error>");
    }
    res.writeHead(200, { "content-type": found.contentType, "content-length": found.body.length });
    res.end(req.method === "HEAD" ? undefined : found.body);
  });
}).listen(9100, "127.0.0.1");
