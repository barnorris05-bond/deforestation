import { z } from "zod";
import { route } from "@/server/api";
import { db } from "@/server/db";

export const dynamic = "force-dynamic";

const Rule = z.object({
  name: z.string().min(1).max(100),
  metric: z.enum(["bounce_rate", "speed_to_lead_min", "spend_usd", "run_failure_rate"]),
  threshold: z.number().finite().nonnegative(),
  severity: z.enum(["critical", "warning"]),
  slaMinutes: z.number().int().min(1).max(10080),
});

export const GET = route({ permission: "app:read" }, async ({ actor }) => {
  const where = { workspaceId: actor.workspaceId };
  const [alerts, rules] = await Promise.all([
    db.alert.findMany({ where: { ...where, status: { not: "resolved" } }, orderBy: { slaDueAt: "asc" }, take: 200 }),
    db.alertRule.findMany({ where, orderBy: { name: "asc" } }),
  ]);
  return { alerts, rules };
});

export const POST = route({ permission: "config:write", body: Rule, audit: "alert_rule.create" }, ({ actor, body }) =>
  db.alertRule.create({ data: { ...body, workspaceId: actor.workspaceId } }),
);
