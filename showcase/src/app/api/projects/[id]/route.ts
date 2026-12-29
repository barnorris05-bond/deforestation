import { z } from "zod";
import { ApiError, mustAffect, route } from "@/server/api";
import { db } from "@/server/db";

export const dynamic = "force-dynamic";

const Patch = z.object({
  version: z.number().int().positive(),
  name: z.string().trim().min(1).max(120).optional(),
  status: z.enum(["discovery", "build", "verify", "shipped"]).optional(),
  mode: z.number().int().min(1).max(7).optional(),
  theme: z.enum(["orbital", "editorial"]).optional(),
});

export const PATCH = route({ permission: "project:write", body: Patch, audit: "project.update" }, async ({ actor, body, params }) => {
  const { version, ...data } = body;
  const result = await db.project.updateMany({
    where: { id: params.id, workspaceId: actor.workspaceId, version },
    data: { ...data, version: { increment: 1 } },
  });
  if (!result.count) throw new ApiError(409, "VERSION_CONFLICT", "Project changed; reload and retry");
  return db.project.findUniqueOrThrow({ where: { id: params.id } });
});

export const DELETE = route({ permission: "project:write", audit: "project.delete" }, async ({ actor, params }) => {
  mustAffect(await db.project.deleteMany({ where: { id: params.id, workspaceId: actor.workspaceId } }));
});
