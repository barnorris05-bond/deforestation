import { z } from "zod";
import { route } from "@/server/api";
import { db } from "@/server/db";

export const dynamic = "force-dynamic";

const HOURS = { "24h": 24, "7d": 168, "30d": 720, "90d": 2160 } as const;
const Query = z.object({ range: z.enum(["24h", "7d", "30d", "90d"]).default("7d") });

export const GET = route({ permission: "app:read", query: Query }, async ({ actor, query }) => {
  const workspaceId = actor.workspaceId;
  const since = new Date(Date.now() - HOURS[query.range] * 3_600_000);
  const month = new Date();
  month.setUTCDate(1);
  month.setUTCHours(0, 0, 0, 0);
  const [byStatus, activeRuns, tier1Signals, openAlerts, spend, workspace] = await Promise.all([
    db.agentSkillRun.groupBy({ by: ["status"], where: { workspaceId, createdAt: { gte: since } }, _count: { _all: true } }),
    db.agentSkillRun.count({ where: { workspaceId, status: { in: ["queued", "running"] } } }),
    db.signal.count({ where: { workspaceId, tier: 1, dismissedAt: null, signalDate: { gte: since } } }),
    db.alert.count({ where: { workspaceId, status: "open" } }),
    db.agentSkillRun.aggregate({ where: { workspaceId, createdAt: { gte: month } }, _sum: { costUsd: true } }),
    db.workspace.findUniqueOrThrow({ where: { id: workspaceId } }),
  ]);
  const count = (status: string) => byStatus.find((r) => r.status === status)?._count._all ?? 0;
  const done = count("succeeded") + count("failed");
  return {
    successRate: done ? count("succeeded") / done : null,
    activeRuns,
    tier1Signals,
    openAlerts,
    budget: { used: Number(spend._sum.costUsd ?? 0), limit: Number(workspace.spendLimitUsd) },
    generatedAt: new Date().toISOString(),
  };
});
