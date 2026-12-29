import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const manifest = JSON.parse(readFileSync(".next/app-build-manifest.json", "utf8"));
const size = (file) => gzipSync(readFileSync(`.next/${file}`)).length;
let failed = false;
let checked = 0;

for (const [route, files] of Object.entries(manifest.pages)) {
  if (!route.endsWith("/page")) continue;
  const layouts = Object.entries(manifest.pages)
    .filter(([key]) => key.endsWith("/layout") && route.startsWith(key.slice(0, -"layout".length)))
    .flatMap(([, value]) => value);
  const unique = [...new Set([...files, ...layouts])].filter((f) => f.endsWith(".js"));
  const kb = unique.reduce((total, f) => total + size(f), 0) / 1024;
  const landing = route === "/page" || route === "/(marketing)/page";
  const limit = landing ? 450 : 220;
  checked++;
  if (kb > limit) failed = true;
  console.log(`${kb > limit ? "FAIL" : "ok  "} ${route} ${kb.toFixed(1)} kB / ${limit} kB`);
}

if (!checked) throw new Error("No routes found in build manifest");
process.exit(failed ? 1 : 0);
