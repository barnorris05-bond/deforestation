import { z } from "zod";
import { cursorArgs, pageQuery, route, toPage } from "@/server/api";
import { db } from "@/server/db";

export const dynamic = "force-dynamic";

const Query = pageQuery.extend({ q: z.string().max(100).optional() });
const Create = z.object({
  name: z.string().trim().min(1).max(120),
  mode: z.number().int().min(1).max(7),
  theme: z.enum(["orbital", "editorial"]),
});

export const GET = route({ permission: "app:read", query: Query }, async ({ actor, query }) => {
  const rows = await db.project.findMany({
    where: { workspaceId: actor.workspaceId, name: query.q ? { contains: query.q, mode: "insensitive" } : undefined },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    ...cursorArgs(query),
  });
  return toPage(rows, query.limit);
});

export const POST = route({ permission: "project:write", body: Create, audit: "project.create" }, ({ actor, body }) =>
  db.project.create({ data: { ...body, workspaceId: actor.workspaceId, ownerId: actor.userId } }),
);
