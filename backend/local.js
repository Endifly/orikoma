import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve } from "node:path";
import { localMember } from "./local-member.js";
import { route } from "./router.js";
const port = Number(process.env.PORT || 4173);
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".wasm": "application/wasm",
  ".gz": "application/octet-stream",
  ".onnx": "application/octet-stream",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".css": "text/css",
  ".woff2": "font/woff2",
};
createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://127.0.0.1:" + port);
    if (!["localhost:" + port, "127.0.0.1:" + port].includes(req.headers.host))
      return res.writeHead(403).end();
    if (
      req.headers.host === "127.0.0.1:" + port &&
      req.method === "GET" &&
      !url.pathname.startsWith("/api/")
    )
      return res
        .writeHead(302, {
          Location: "http://localhost:" + port + url.pathname + url.search,
        })
        .end();
    if (url.pathname.startsWith("/api/")) {
      const chunks = [];
      let length = 0;
      for await (const chunk of req) {
        chunks.push(chunk);
        length += chunk.length;
        if (length > 150000) return res.writeHead(413).end();
      }
      url.host = req.headers.host;
      const request = new Request(url, {
        method: req.method,
        headers: req.headers,
        body: length ? Buffer.concat(chunks) : undefined,
      });
      const r = await route(
        request,
        process.env,
        localMember(request, process.env),
      );
      return res
        .writeHead(r.status, Object.fromEntries(r.headers))
        .end(await r.text());
    }
    const file = resolve(
      "web",
      "." + (url.pathname === "/" ? "/index.html" : url.pathname),
    );
    if (!file.startsWith(resolve("web") + "/")) throw Error();
    const content = await readFile(file);
    res
      .writeHead(200, { "Content-Type": types[extname(file)] || "text/plain" })
      .end(content);
  } catch {
    res.writeHead(404).end();
  }
}).listen(port, "127.0.0.1", () => console.log("http://localhost:" + port));
