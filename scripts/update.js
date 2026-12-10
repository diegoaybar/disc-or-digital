// One build: fetch due prices, save history, write public/api. Used by the GitHub Action.
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { build } from "../lib/build.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
try { process.loadEnvFile(join(ROOT, ".env")); } catch {}
await build(ROOT);
