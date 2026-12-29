import { z } from "zod";
import { ApiError, route } from "@/server/api";
import { db } from "@/server/db";

export const dynamic = "force-dynamic";

const Policies = z.object({ sessionHours: z.number().int().min(1).max(24), ipAllowlist: z.array(z.string().ip()).max(100) });

export const GET = route({ permission: "audit:read" }, async ({ actor }) =>
  (await db.workspace.findUniqueOrThrow({ where: { id: actor.workspaceId } })).policies,
);

export const PATCH = route({ permission: "member:manage", body: Policies, audit: "policy.update" }, async ({ actor, body }) => {
  if (body.ipAllowlist.length && !body.ipAllowlist.includes(actor.ip)) {
    throw new ApiError(422, "WOULD_LOCK_OUT", "Include your current address");
  }
  await db.workspace.update({ where: { id: actor.workspaceId }, data: { policies: body } });
});
