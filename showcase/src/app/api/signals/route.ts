import { z } from "zod";
import { cursorArgs, pageQuery, route, toPage } from "@/server/api";
import { db } from "@/server/db";
import { ingestSignal, SignalInput } from "@/server/signals";

export const dynamic = "force-dynamic";

const Query = pageQuery.extend({ tier: z.coerce.number().int().min(1).max(3).optional(), q: z.string().max(100).optional() });

export const GET = route({ permission: "app:read", query: Query }, async ({ actor, query }) => {
  const rows = await db.signal.findMany({
    where: {
      workspaceId: actor.workspaceId,
      dismissedAt: null,
      tier: query.tier,
      account: query.q ? { contains: query.q.toLowerCase() } : undefined,
    },
    orderBy: [{ signalDate: "desc" }, { id: "desc" }],
    ...cursorArgs(query),
  });
  return toPage(rows, query.limit);
});

export const POST = route({ permission: "config:write", body: SignalInput, audit: "signal.create" }, ({ actor, body }) =>
  ingestSignal(actor.workspaceId, body),
);
