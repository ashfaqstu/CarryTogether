// Serve docs/ the way GitHub Pages does, for local use: http://localhost:8080/
import { readFile } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../docs/", import.meta.url));
const PORT = Number(process.argv[2] || 8080);
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".jpg": "image/jpeg",
  ".svg": "image/svg+xml", ".woff2": "font/woff2",
};

async function serve(request, response) {
  try {
    const url = new URL(request.url, "http://localhost");
    let file = path.join(ROOT, decodeURIComponent(url.pathname));
    if (url.pathname.endsWith("/")) file = path.join(file, "index.html");
    if (!file.startsWith(ROOT)) throw new Error("outside the site");
    const body = await readFile(file);
    response.writeHead(200, {
      "Content-Type": TYPES[path.extname(file)] || "application/octet-stream",
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "no-store",
    });
    response.end(body);
  } catch {
    response.writeHead(404, { "Content-Type": "text/plain" });
    response.end("Not found");
  }
}

// "localhost" can mean either loopback address, so answer on both. Nothing else on
// the network can reach it.
for (const host of ["127.0.0.1", "::1"]) {
  http.createServer(serve).on("error", (error) => console.error(`${host}: ${error.message}`)).listen(PORT, host);
}
console.log(`CarryTogether: http://localhost:${PORT}/`);
