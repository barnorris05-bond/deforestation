import { z } from "zod";
import { ApiError, route } from "@/server/api";
import { db } from "@/server/db";
import { emit } from "@/server/events";

export const dynamic = "force-dynamic";

export const GET = route({ permission: "app:read" }, async ({ actor, params }) => {
  const run = await db.agentSkillRun.findFirst({ where: { id: params.id, workspaceId: actor.workspaceId } });
  if (!run) throw new ApiError(404, "NOT_FOUND", "Run not found");
  return run;
});

export const PATCH = route(
  { permission: "run:execute", body: z.object({ action: z.enum(["cancel", "retry"]) }), audit: "run.control" },
  async ({ actor, body, params }) => {
    const scope = { id: params.id, workspaceId: actor.workspaceId };
    const result = body.action === "cancel"
      ? await db.agentSkillRun.updateMany({
          where: { ...scope, status: { in: ["queued", "running"] } },
          data: { status: "cancelled", finishedAt: new Date() },
        })
      : await db.agentSkillRun.updateMany({
          where: { ...scope, status: { in: ["failed", "cancelled", "paused_budget"] } },
          data: { status: "queued", error: null, finishedAt: null },
        });
    if (!result.count) throw new ApiError(409, "INVALID_TRANSITION", `Cannot ${body.action} this run`);
    await emit(actor.workspaceId, `run:${params.id}`, "status", { action: body.action });
  },
);
