import { z } from "zod";
import { mustAffect, route } from "@/server/api";
import { db } from "@/server/db";

export const dynamic = "force-dynamic";

const Patch = z.object({ assigneeId: z.string().max(64).nullable().optional(), dismissed: z.boolean().optional() });

export const PATCH = route({ permission: "config:write", body: Patch, audit: "signal.update" }, async ({ actor, body, params }) => {
  mustAffect(await db.signal.updateMany({
    where: { id: params.id, workspaceId: actor.workspaceId },
    data: {
      assigneeId: body.assigneeId,
      dismissedAt: body.dismissed === undefined ? undefined : body.dismissed ? new Date() : null,
    },
  }));
});

export const DELETE = route({ permission: "config:write", audit: "signal.delete" }, async ({ actor, params }) => {
  mustAffect(await db.signal.deleteMany({ where: { id: params.id, workspaceId: actor.workspaceId } }));
});
