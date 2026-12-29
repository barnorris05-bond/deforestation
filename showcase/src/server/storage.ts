import path from "node:path";

const root = () => path.resolve(process.env.STORAGE_DIR ?? "./.storage");

export function storagePath(key: string): string {
  const full = path.resolve(root(), key);
  if (!full.startsWith(root() + path.sep)) throw new Error("Invalid storage key");
  return full;
}
