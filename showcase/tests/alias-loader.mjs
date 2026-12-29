import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const srcRoot = path.resolve(process.cwd(), "src");

const NEXT_SUBPATHS = new Set(["next/server", "next/headers"]);

const EMPTY_MODULE = new URL("./empty.mjs", import.meta.url).href;

export async function resolve(specifier, context, nextResolve) {
  if (specifier === "server-only") {
    return nextResolve(EMPTY_MODULE, context);
  }
  if (NEXT_SUBPATHS.has(specifier)) {
    return nextResolve(`${specifier}.js`, context);
  }
  if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.startsWith("file:") && !path.extname(specifier)) {
    const base = fileURLToPath(new URL(specifier, context.parentURL));
    for (const candidate of [`${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")]) {
      if (fs.existsSync(candidate)) {
        return nextResolve(pathToFileURL(candidate).href, context);
      }
    }
  }
  if (specifier.startsWith("@/")) {
    const rel = specifier.slice(2);
    const candidates = [
      path.join(srcRoot, `${rel}.ts`),
      path.join(srcRoot, `${rel}.tsx`),
      path.join(srcRoot, rel, "index.ts"),
      path.join(srcRoot, rel),
    ];
    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        return nextResolve(pathToFileURL(candidate).href, context);
      }
    }
  }
  return nextResolve(specifier, context);
}
