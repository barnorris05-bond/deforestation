import { z } from "zod";
import { route } from "@/server/api";
import { db } from "@/server/db";
import { SKILLS } from "@/config/skillCatalog";

export const dynamic = "force-dynamic";

const Pins = z.object({ pins: z.array(z.string().refine((s) => SKILLS.some((k) => k.slug === s))).max(12) });

export const GET = route({ permission: "run:execute" }, async ({ actor }) => {
  const [member, recent] = await Promise.all([
    db.membership.findUniqueOrThrow({
      where: { userId_workspaceId: { userId: actor.userId, workspaceId: actor.workspaceId } },
    }),
    db.agentSkillRun.findMany({
      where: { workspaceId: actor.workspaceId, createdById: actor.userId },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
  ]);
  return { pins: member.pins, recent };
});

export const PATCH = route({ permission: "run:execute", body: Pins }, async ({ actor, body }) => {
  await db.membership.update({
    where: { userId_workspaceId: { userId: actor.userId, workspaceId: actor.workspaceId } },
    data: { pins: body.pins },
  });
});
