import { z } from "zod";
import { route } from "@/server/api";
import { db } from "@/server/db";

export const dynamic = "force-dynamic";

const Budgets = z.object({
  appJsKb: z.number().positive(), landingJsKb: z.number().positive(), mediaMb: z.number().positive(),
  lcpMs: z.number().int().positive(), cls: z.number().positive(),
});

export const GET = route({ permission: "app:read" }, async ({ actor }) => {
  const [workspace, reports] = await Promise.all([
    db.workspace.findUniqueOrThrow({ where: { id: actor.workspaceId } }),
    db.budgetReport.findMany({ where: { workspaceId: actor.workspaceId }, orderBy: { createdAt: "desc" }, take: 200 }),
  ]);
  return { budgets: workspace.budgets, reports };
});

export const PATCH = route({ permission: "config:write", body: Budgets, audit: "budget.update" }, async ({ actor, body }) => {
  await db.workspace.update({ where: { id: actor.workspaceId }, data: { budgets: body } });
});
