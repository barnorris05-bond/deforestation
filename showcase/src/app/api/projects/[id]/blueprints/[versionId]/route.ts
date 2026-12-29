import { ApiError, mustAffect, route } from "@/server/api";
import { db } from "@/server/db";

export const dynamic = "force-dynamic";

export const GET = route({ permission: "app:read" }, async ({ actor, params }) => {
  const version = await db.blueprintVersion.findFirst({
    where: { id: params.versionId, projectId: params.id, project: { workspaceId: actor.workspaceId } },
  });
  if (!version) throw new ApiError(404, "NOT_FOUND", "Version not found");
  return version;
});

export const DELETE = route({ permission: "project:write", audit: "blueprint.delete" }, async ({ actor, params }) => {
  mustAffect(await db.blueprintVersion.deleteMany({
    where: { id: params.versionId, projectId: params.id, project: { workspaceId: actor.workspaceId } },
  }));
});
