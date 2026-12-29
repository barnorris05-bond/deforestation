import { z } from "zod";
import { cursorArgs, pageQuery, route, toPage } from "@/server/api";
import { db } from "@/server/db";

export const dynamic = "force-dynamic";

const Query = pageQuery.extend({ actor: z.string().max(64).optional(), action: z.string().max(64).optional() });

export const GET = route({ permission: "audit:read", query: Query }, async ({ actor, query }) => {
  const rows = await db.auditLog.findMany({
    where: { workspaceId: actor.workspaceId, actorId: query.actor, action: query.action },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    ...cursorArgs(query),
  });
  return toPage(rows, query.limit);
});
