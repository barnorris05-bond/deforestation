import { z } from "zod";
import { Page, route } from "@/server/api";
import { db } from "@/server/db";

export const dynamic = "force-dynamic";

const Query = z.object({
  cursor: z.string().regex(/^\d+$/).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  type: z.string().max(64).optional(),
});

export const GET = route({ permission: "app:read", query: Query }, async ({ actor, query }) => {
  const rows = await db.event.findMany({
    where: {
      workspaceId: actor.workspaceId,
      channel: "activity",
      type: query.type,
      id: query.cursor ? { lt: BigInt(query.cursor) } : undefined,
    },
    orderBy: { id: "desc" },
    take: query.limit + 1,
  });
  const items = rows.slice(0, query.limit).map((r) => ({ id: String(r.id), type: r.type, payload: r.payload, ts: r.createdAt }));
  return new Page(items, rows.length > query.limit ? items[items.length - 1]!.id : null);
});
