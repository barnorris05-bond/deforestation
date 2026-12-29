import { z } from "zod";
import { mustAffect, route } from "@/server/api";
import { db } from "@/server/db";

export const dynamic = "force-dynamic";

const Patch = z.object({
  status: z.enum(["open", "acknowledged", "snoozed", "resolved"]).optional(),
  assigneeId: z.string().max(64).nullable().optional(),
  snoozedTo: z.coerce.date().nullable().optional(),
});

export const PATCH = route({ permission: "config:write", body: Patch, audit: "alert.update" }, async ({ actor, body, params }) => {
  mustAffect(await db.alert.updateMany({ where: { id: params.id, workspaceId: actor.workspaceId }, data: body }));
});

/** Deletes an alert rule; its past alerts remain. */
export const DELETE = route({ permission: "config:write", audit: "alert_rule.delete" }, async ({ actor, params }) => {
  mustAffect(await db.alertRule.deleteMany({ where: { id: params.id, workspaceId: actor.workspaceId } }));
});
