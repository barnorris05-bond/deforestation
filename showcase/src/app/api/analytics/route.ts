import { z } from "zod";
import { route } from "@/server/api";
import { db } from "@/server/db";

export const dynamic = "force-dynamic";

const Query = z.object({ days: z.coerce.number().int().min(1).max(90).default(30) });

export const GET = route({ permission: "app:read", query: Query }, async ({ actor, query }) => {
  const since = new Date(Date.now() - query.days * 86_400_000);
  const tierSeries = await db.$queryRaw<{ day: Date; tier: number; count: number }[]>`
    SELECT date_trunc('day', "signalDate") AS day, "tier", COUNT(*)::int AS count
    FROM "Signal"
    WHERE "workspaceId" = ${actor.workspaceId} AND "signalDate" >= ${since} AND "dismissedAt" IS NULL
    GROUP BY 1, 2 ORDER BY 1, 2`;
  const runs = await db.agentSkillRun.findMany({
    where: { workspaceId: actor.workspaceId, createdAt: { gte: since } },
    select: { stages: true },
    take: 1000,
  });
  const funnel = new Map<string, { name: string; in: number; out: number }>();
  for (const run of runs) {
    for (const s of run.stages as { name: string; in: number; out: number }[]) {
      const total = funnel.get(s.name) ?? { name: s.name, in: 0, out: 0 };
      total.in += s.in;
      total.out += s.out;
      funnel.set(s.name, total);
    }
  }
  return { tierSeries, funnel: [...funnel.values()] };
});
