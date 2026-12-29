import { Prisma, type Role } from "@prisma/client";
import { z } from "zod";
import { ApiError, route, type Actor } from "@/server/api";
import { db } from "@/server/db";

export const dynamic = "force-dynamic";

async function change(actor: Actor, id: string, role: Role | null) {
  await db.$transaction(async (tx) => {
    const target = await tx.membership.findFirst({ where: { id, workspaceId: actor.workspaceId } });
    if (!target) throw new ApiError(404, "NOT_FOUND", "Member not found");
    if ((target.role === "owner" || role === "owner") && actor.role !== "owner") {
      throw new ApiError(403, "FORBIDDEN", "Only owners manage owners");
    }
    if (target.role === "owner" && role !== "owner") {
      const owners = await tx.membership.count({ where: { workspaceId: actor.workspaceId, role: "owner" } });
      if (owners <= 1) throw new ApiError(409, "LAST_OWNER", "A workspace needs one owner");
    }
    if (role) await tx.membership.update({ where: { id }, data: { role } });
    else await tx.membership.delete({ where: { id } });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export const PATCH = route(
  { permission: "member:manage", body: z.object({ role: z.enum(["owner", "admin", "builder", "analyst", "viewer"]) }), audit: "member.role" },
  ({ actor, body, params }) => change(actor, params.id!, body.role),
);

export const DELETE = route({ permission: "member:manage", audit: "member.remove" }, ({ actor, params }) =>
  change(actor, params.id!, null),
);
