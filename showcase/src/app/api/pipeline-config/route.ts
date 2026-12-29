import { z } from "zod";
import { ApiError, route } from "@/server/api";
import { db } from "@/server/db";

export const dynamic = "force-dynamic";

const SECRET_KEY = /(secret|token|password|api[_-]?key)$/i;

function hasRawSecret(value: unknown, key = ""): boolean {
  if (typeof value === "string") return SECRET_KEY.test(key) && !value.startsWith("secretRef:");
  if (value && typeof value === "object") return Object.entries(value).some(([k, v]) => hasRawSecret(v, k));
  return false;
}

const Section = z.record(z.string(), z.unknown());
const Body = z.object({
  version: z.number().int().min(0),
  config: z.object({ stack: Section, icp: Section, offer: Section, state: Section })
    .refine((c) => !hasRawSecret(c), "Use secretRef:<provider> instead of raw secrets"),
});

export const GET = route({ permission: "config:write" }, ({ actor }) =>
  db.pipelineConfig.findMany({ where: { workspaceId: actor.workspaceId }, orderBy: { version: "desc" }, take: 20 }),
);

export const PATCH = route({ permission: "config:write", body: Body, audit: "config.save" }, async ({ actor, body }) => {
  const latest = await db.pipelineConfig.findFirst({ where: { workspaceId: actor.workspaceId }, orderBy: { version: "desc" } });
  if ((latest?.version ?? 0) !== body.version) throw new ApiError(409, "CONFIG_CONFLICT", "Config changed", latest);
  return db.pipelineConfig.create({
    data: { workspaceId: actor.workspaceId, authorId: actor.userId, version: body.version + 1, config: body.config as object },
  });
});
