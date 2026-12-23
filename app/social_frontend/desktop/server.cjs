const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const sea = require("node:sea");

const root = path.join(__dirname, "site");
const embedded = sea.isSea();
const embeddedFiles = embedded
  ? new Set(JSON.parse(sea.getAsset("__site_manifest", "utf8")))
  : null;
const port = 41782;
const origin = `http://127.0.0.1:${port}`;
const types = {
  ".css": "text/css",
  ".js": "text/javascript",
  ".html": "text/html",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".ico": "image/x-icon",
};

if (!embedded && !fs.existsSync(path.join(root, "index.html"))) {
  throw new Error(
    "The packaged site is missing. Run npm run desktop:package first.",
  );
}

const server = http.createServer((request, response) => {
  if (
    !["GET", "HEAD"].includes(request.method) ||
    ![`127.0.0.1:${port}`, `localhost:${port}`].includes(request.headers.host)
  ) {
    response.writeHead(400).end("Invalid request");
    return;
  }
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url, origin).pathname);
    if (pathname.includes("\0")) throw new Error("Invalid URL");
  } catch {
    response.writeHead(400).end("Invalid URL");
    return;
  }
  let file = path.resolve(root, `.${pathname}`);
  if (file !== root && !file.startsWith(`${root}${path.sep}`)) {
    response.writeHead(403).end("Forbidden");
    return;
  }
  if (file === root) file = path.join(root, "index.html");
  const assetKey = (candidate) =>
    path.relative(root, candidate).split(path.sep).join("/");
  const exists = (candidate) =>
    embedded
      ? embeddedFiles.has(assetKey(candidate))
      : fs.existsSync(candidate);
  if (!exists(file) && !path.extname(file)) file += ".html";
  if (embedded) {
    const key = assetKey(file);
    if (!embeddedFiles.has(key)) {
      response.writeHead(404).end("Not found");
      return;
    }
    let data;
    try {
      data = Buffer.from(sea.getRawAsset(key));
    } catch (error) {
      console.error(`Unable to read packaged asset ${key}: ${error.message}`);
      response.writeHead(500).end("Unable to read packaged asset");
      return;
    }
    response.writeHead(200, {
      "Content-Type":
        types[path.extname(file).toLowerCase()] || "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
    });
    response.end(request.method === "HEAD" ? undefined : data);
    return;
  }
  fs.stat(file, (error, stat) => {
    if (error || !stat.isFile()) {
      response.writeHead(404).end("Not found");
      return;
    }
    response.writeHead(200, {
      "Content-Type":
        types[path.extname(file).toLowerCase()] || "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
    });
    if (request.method === "HEAD") {
      response.end();
    } else {
      const stream = fs.createReadStream(file);
      stream.on("error", () => response.destroy());
      stream.pipe(response);
    }
  });
});

server.on("error", (error) => {
  console.error(`Cannot start Aveyrin Social on ${origin}: ${error.message}`);
  process.exitCode = 1;
});

server.listen(port, "127.0.0.1", () => {
  console.log(
    `Aveyrin Social is available at ${origin}. Keep this window open; press Ctrl+C to stop.`,
  );
  if (process.argv.includes("--no-open")) return;
  const command =
    process.platform === "win32"
      ? "rundll32.exe"
      : process.platform === "darwin"
        ? "open"
        : "xdg-open";
  const args =
    process.platform === "win32"
      ? ["url.dll,FileProtocolHandler", origin]
      : [origin];
  const browser = spawn(command, args, { stdio: "ignore" });
  browser.on("error", (error) =>
    console.error(`Open ${origin} manually: ${error.message}`),
  );
});
