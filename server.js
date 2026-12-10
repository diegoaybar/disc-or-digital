// Local preview: builds the static data, serves public/ and rebuilds every 30 minutes.
// GitHub Pages serves the same public/ folder, built by .github/workflows/update.yml.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "./lib/build.js";

const ROOT = fileURLToPath(new URL(".", import.meta.url));
try { process.loadEnvFile(join(ROOT, ".env")); } catch {}
const PORT = +process.env.PORT || 5173;
const PUB = join(ROOT, "public");
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png" };

await build(ROOT);
setInterval(() => build(ROOT).catch((e) => console.error(e)), 30 * 60e3);

createServer(async (req, res) => {
  let file = normalize(join(PUB, decodeURIComponent(new URL(req.url, "http://x").pathname)));
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
  if (!file.startsWith(PUB) || !existsSync(file)) { res.writeHead(404); return res.end("Not found"); }
  res.writeHead(200, { "Content-Type": TYPES[extname(file)] || "application/octet-stream", "Cache-Control": "no-store" });
  res.end(await readFile(file));
}).listen(PORT, () => console.log(`Disc or Digital on http://localhost:${PORT}`));
