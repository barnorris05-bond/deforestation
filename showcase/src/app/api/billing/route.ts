import { z } from "zod";
import { route } from "@/server/api";
import { db } from "@/server/db";

export const dynamic = "force-dynamic";

const Patch = z.object({
  spendLimitUsd: z.number().positive().max(1_000_000).optional(),
  breaker: z.object({ metric: z.enum(["bounce_rate", "monthly_spend"]), threshold: z.number().nonnegative(), reset: z.boolean() }).optional(),
});

export const GET = route({ permission: "billing:manage" }, async ({ actor }) => {
  const month = new Date();
  month.setUTCDate(1);
  month.setUTCHours(0, 0, 0, 0);
  const [workspace, breakers, bySkill] = await Promise.all([
    db.workspace.findUniqueOrThrow({ where: { id: actor.workspaceId } }),
    db.breaker.findMany({ where: { workspaceId: actor.workspaceId } }),
    db.agentSkillRun.groupBy({
      by: ["skillSlug"],
      where: { workspaceId: actor.workspaceId, createdAt: { gte: month } },
      _sum: { costUsd: true },
    }),
  ]);
  return {
    limit: Number(workspace.spendLimitUsd),
    spend: bySkill.reduce((total, row) => total + Number(row._sum.costUsd ?? 0), 0),
    bySkill: bySkill.map((r) => ({ skill: r.skillSlug, cost: Number(r._sum.costUsd ?? 0) })),
    breakers,
  };
});

export const PATCH = route({ permission: "billing:manage", body: Patch, audit: "billing.update" }, async ({ actor, body }) => {
  const workspaceId = actor.workspaceId;
  if (body.spendLimitUsd) await db.workspace.update({ where: { id: workspaceId }, data: { spendLimitUsd: body.spendLimitUsd } });
  if (body.breaker) {
    const { metric, threshold, reset } = body.breaker;
    await db.breaker.upsert({
      where: { workspaceId_metric: { workspaceId, metric } },
      update: { threshold, ...(reset ? { tripped: false, trippedAt: null } : {}) },
      create: { workspaceId, metric, threshold },
    });
  }
});
