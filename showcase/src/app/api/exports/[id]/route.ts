import { readFile } from "node:fs/promises";
import { ApiError, route } from "@/server/api";
import { db } from "@/server/db";
import { storagePath } from "@/server/storage";

export const dynamic = "force-dynamic";

export const GET = route({ permission: "data:export", audit: "export.download" }, async ({ actor, params }) => {
  const job = await db.exportJob.findFirst({ where: { id: params.id, workspaceId: actor.workspaceId } });
  if (!job || job.expiresAt < new Date()) throw new ApiError(404, "NOT_FOUND", "Export expired or missing");
  return new Response(await readFile(storagePath(job.storageKey)), {
    headers: {
      "content-type": "application/octet-stream",
      "content-disposition": `attachment; filename="${job.dataset}.${job.format}"`,
      "cache-control": "private, no-store",
    },
  });
});
