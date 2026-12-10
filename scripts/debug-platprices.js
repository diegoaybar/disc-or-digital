// Shows a raw PlatPrices response next to what lib/platprices.js made of it.
//   npm run debug:platprices -- "Astro Bot"
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import * as platprices from "../lib/platprices.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
try { process.loadEnvFile(join(ROOT, ".env")); } catch {}
const key = process.env.PLATPRICES_KEY, region = process.env.PLATPRICES_REGION || "US";
if (!key) { console.error("Set PLATPRICES_KEY in .env first"); process.exit(1); }
const name = process.argv[2] || "Astro Bot";
console.log("Raw response:\n", JSON.stringify(await platprices.raw(key, { name, region }), null, 2));
console.log("\nMapped:\n", JSON.stringify(await platprices.lookup(key, region, { name }), null, 2));
