import { z } from "zod";
import { SKILLS } from "@/config/skillCatalog";
import { ApiError, cursorArgs, pageQuery, route, toPage } from "@/server/api";
import { db } from "@/server/db";
import { emit } from "@/server/events";

export const dynamic = "force-dynamic";

const Query = pageQuery.extend({
  status: z.enum(["queued", "running", "succeeded", "failed", "cancelled", "paused_budget"]).optional(),
  skill: z.string().max(64).optional(),
});
const Create = z.object({
  skillSlug: z.string().refine((s) => SKILLS.some((k) => k.slug === s), "Unknown skill"),
  input: z.record(z.string(), z.union([z.string().max(2000), z.number(), z.boolean()])),
  maxCostUsd: z.number().positive().max(1000).default(5),
});

export const GET = route({ permission: "app:read", query: Query }, async ({ actor, query }) => {
  const rows = await db.agentSkillRun.findMany({
    where: { workspaceId: actor.workspaceId, status: query.status, skillSlug: query.skill },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    ...cursorArgs(query),
  });
  return toPage(rows, query.limit);
});

export const POST = route(
  { permission: "run:execute", body: Create, audit: "run.create", perMinute: 20 },
  async ({ actor, body }) => {
    const tripped = await db.breaker.count({ where: { workspaceId: actor.workspaceId, tripped: true } });
    if (tripped) throw new ApiError(423, "BREAKER_TRIPPED", "A circuit breaker is tripped");
    const run = await db.agentSkillRun.create({
      data: { ...body, workspaceId: actor.workspaceId, createdById: actor.userId },
    });
    await emit(actor.workspaceId, "activity", "run.queued", { runId: run.id, skill: run.skillSlug });
    return run;
  },
);
