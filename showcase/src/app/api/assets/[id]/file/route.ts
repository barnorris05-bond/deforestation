import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { ApiError, route } from "@/server/api";
import { db } from "@/server/db";
import { storagePath } from "@/server/storage";

export const dynamic = "force-dynamic";

export const GET = route({ permission: "app:read", perMinute: 600 }, async ({ actor, params, req }) => {
  const asset = await db.asset.findFirst({ where: { id: params.id, workspaceId: actor.workspaceId } });
  if (!asset) throw new ApiError(404, "NOT_FOUND", "Asset not found");
  const match = req.headers.get("range")?.match(/^bytes=(\d+)-(\d*)$/);
  const start = match ? Number(match[1]) : 0;
  const end = match?.[2] ? Math.min(Number(match[2]), asset.bytes - 1) : asset.bytes - 1;
  if (start > end) return new Response(null, { status: 416, headers: { "content-range": `bytes */${asset.bytes}` } });
  const stream = Readable.toWeb(createReadStream(storagePath(asset.storageKey), { start, end })) as ReadableStream;
  return new Response(stream, {
    status: match ? 206 : 200,
    headers: {
      "content-type": asset.mime,
      "content-length": String(end - start + 1),
      "accept-ranges": "bytes",
      "cache-control": "private, max-age=3600",
      "x-content-type-options": "nosniff",
      ...(match ? { "content-range": `bytes ${start}-${end}/${asset.bytes}` } : {}),
    },
  });
});
