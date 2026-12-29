import { unlink } from "node:fs/promises";
import { z } from "zod";
import { ApiError, mustAffect, route } from "@/server/api";
import { db } from "@/server/db";
import { storagePath } from "@/server/storage";

export const dynamic = "force-dynamic";

const Patch = z.object({
  name: z.string().min(1).max(200).optional(),
  posterId: z.string().max(64).nullable().optional(),
  meta: z.object({ keyframes: z.array(z.number().nonnegative()).max(2000), seams: z.array(z.number().nonnegative()).max(100) }).optional(),
});

export const PATCH = route({ permission: "asset:write", body: Patch }, async ({ actor, body, params }) => {
  if (body.posterId) {
    const poster = await db.asset.findFirst({ where: { id: body.posterId, workspaceId: actor.workspaceId, kind: "image" } });
    if (!poster) throw new ApiError(422, "VALIDATION_FAILED", "Poster must be an image in this workspace");
  }
  mustAffect(await db.asset.updateMany({ where: { id: params.id, workspaceId: actor.workspaceId }, data: body }));
});

export const DELETE = route({ permission: "asset:write", audit: "asset.delete" }, async ({ actor, params }) => {
  const asset = await db.asset.findFirst({ where: { id: params.id, workspaceId: actor.workspaceId } });
  if (!asset) throw new ApiError(404, "NOT_FOUND", "Asset not found");
  await db.asset.delete({ where: { id: asset.id } });
  await unlink(storagePath(asset.storageKey)).catch(() => console.error("orphaned file", asset.storageKey));
});
