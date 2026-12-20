import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const srcRoot = path.resolve(process.cwd(), "src");

export async function resolve(specifier, context, nextResolve) {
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
