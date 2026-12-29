import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { ApiError, cursorArgs, pageQuery, route, toPage } from "@/server/api";
import { db } from "@/server/db";
import { storagePath } from "@/server/storage";

export const dynamic = "force-dynamic";

const MAX = 50 * 1024 * 1024;
const TYPES = [
  { mime: "image/webp", ext: "webp", kind: "image", test: (b: Buffer) => b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP" },
  { mime: "image/png", ext: "png", kind: "image", test: (b: Buffer) => b.subarray(0, 4).toString("hex") === "89504e47" },
  { mime: "image/jpeg", ext: "jpg", kind: "image", test: (b: Buffer) => b.subarray(0, 3).toString("hex") === "ffd8ff" },
  { mime: "video/mp4", ext: "mp4", kind: "video", test: (b: Buffer) => b.toString("ascii", 4, 8) === "ftyp" },
];

export const GET = route(
  { permission: "app:read", query: pageQuery.extend({ kind: z.enum(["image", "video"]).optional() }) },
  async ({ actor, query }) => {
    const rows = await db.asset.findMany({
      where: { workspaceId: actor.workspaceId, kind: query.kind },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      ...cursorArgs(query),
    });
    return toPage(rows, query.limit);
  },
);

export const POST = route({ permission: "asset:write", audit: "asset.upload", perMinute: 30 }, async ({ actor, req }) => {
  if (Number(req.headers.get("content-length") ?? 0) > MAX + 10_000) throw new ApiError(413, "UPLOAD_REJECTED", "File exceeds 50 MB");
  const file = (await req.formData()).get("file");
  if (!(file instanceof File) || file.size > MAX) throw new ApiError(422, "UPLOAD_REJECTED", "Attach one file up to 50 MB");
  const bytes = Buffer.from(await file.arrayBuffer());
  const type = TYPES.find((t) => t.test(bytes));
  if (!type) throw new ApiError(415, "UPLOAD_REJECTED", "Only WebP, PNG, JPEG and MP4 are accepted");
  const storageKey = `assets/${actor.workspaceId}/${randomUUID()}.${type.ext}`;
  const target = storagePath(storageKey);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, bytes);
  return db.asset.create({
    data: { workspaceId: actor.workspaceId, name: file.name.slice(0, 200), kind: type.kind, mime: type.mime, bytes: bytes.length, storageKey },
  });
});
