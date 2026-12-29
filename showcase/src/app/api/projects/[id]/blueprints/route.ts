import { z } from "zod";
import { ApiError, route } from "@/server/api";
import { sha256 } from "@/server/crypto";
import { db } from "@/server/db";

export const dynamic = "force-dynamic";

const Create = z.object({ semver: z.string().regex(/^\d+\.\d+\.\d+$/), markdown: z.string().min(1).max(2_000_000) });

export const GET = route({ permission: "app:read" }, ({ actor, params }) =>
  db.blueprintVersion.findMany({
    where: { projectId: params.id, project: { workspaceId: actor.workspaceId } },
    select: { id: true, semver: true, sha256: true, authorId: true, createdAt: true },
    orderBy: { createdAt: "desc" },
    take: 100,
  }),
);

/** Restoring a version is a POST of its markdown under a new semver. */
export const POST = route({ permission: "project:write", body: Create, audit: "blueprint.create" }, async ({ actor, body, params }) => {
  const project = await db.project.findFirst({ where: { id: params.id, workspaceId: actor.workspaceId } });
  if (!project) throw new ApiError(404, "NOT_FOUND", "Project not found");
  return db.blueprintVersion.create({
    data: { ...body, projectId: project.id, authorId: actor.userId, sha256: sha256(body.markdown) },
  });
});
