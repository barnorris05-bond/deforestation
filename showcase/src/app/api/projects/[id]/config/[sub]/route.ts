import { z } from "zod";
import { ApiError, route } from "@/server/api";
import { db } from "@/server/db";
import { REPOS } from "@/config/repoCatalog";

export const dynamic = "force-dynamic";

const SCHEMAS = {
  stack: z.object({
    items: z.array(z.object({
      repo: z.string().refine((r) => REPOS.some((x) => x.repo === r), "Unknown repository"),
      role: z.enum(["core", "support", "evaluate"]),
      notes: z.string().max(500).default(""),
    })).max(100),
  }),
  engine: z.object({
    mode: z.number().int().min(1).max(7),
    theme: z.enum(["orbital", "editorial"]),
    scrollVh: z.number().int().min(500).max(600),
    acts: z.array(z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)])).length(4),
    mobileScale: z.number().min(0.1).max(1),
    bloom: z.boolean(),
  }),
} as const;

async function owned(projectId: string, workspaceId: string, sub: string) {
  if (sub !== "stack" && sub !== "engine") throw new ApiError(404, "NOT_FOUND", "Unknown config");
  const project = await db.project.findFirst({ where: { id: projectId, workspaceId } });
  if (!project) throw new ApiError(404, "NOT_FOUND", "Project not found");
  return sub;
}

export const GET = route({ permission: "app:read" }, async ({ actor, params }) => {
  const sub = await owned(params.id!, actor.workspaceId, params.sub!);
  return db.projectTabConfig.findUnique({ where: { projectId_tab_sub: { projectId: params.id!, tab: "projects", sub } } });
});

export const PATCH = route(
  { permission: "project:write", body: z.object({ version: z.number().int().min(0), config: z.unknown() }), audit: "project.config" },
  async ({ actor, body, params }) => {
    const sub = await owned(params.id!, actor.workspaceId, params.sub!);
    const config = SCHEMAS[sub].parse(body.config);
    const key = { projectId: params.id!, tab: "projects", sub };
    if (body.version === 0) {
      const existing = await db.projectTabConfig.findUnique({ where: { projectId_tab_sub: key } });
      if (existing) throw new ApiError(409, "VERSION_CONFLICT", "Config changed; reload and retry");
      return db.projectTabConfig.create({ data: { ...key, config } });
    }
    const result = await db.projectTabConfig.updateMany({
      where: { ...key, version: body.version },
      data: { config, version: { increment: 1 } },
    });
    if (!result.count) throw new ApiError(409, "VERSION_CONFLICT", "Config changed; reload and retry");
    return db.projectTabConfig.findUniqueOrThrow({ where: { projectId_tab_sub: key } });
  },
);

export const DELETE = route({ permission: "project:write", audit: "project.config_delete" }, async ({ actor, params }) => {
  const sub = await owned(params.id!, actor.workspaceId, params.sub!);
  await db.projectTabConfig.deleteMany({ where: { projectId: params.id, tab: "projects", sub } });
});
