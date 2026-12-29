import { z } from "zod";
import { PERMISSIONS } from "@/config/rbac";
import { ApiError, mustAffect, route } from "@/server/api";
import { sha256, token } from "@/server/crypto";
import { db } from "@/server/db";

export const dynamic = "force-dynamic";

const Create = z.object({ name: z.string().min(1).max(80), scopes: z.array(z.enum(PERMISSIONS)).min(1) });

export const GET = route({ permission: "integration:manage" }, ({ actor }) =>
  db.apiKey.findMany({
    where: { workspaceId: actor.workspaceId, revokedAt: null },
    select: { id: true, name: true, prefix: true, scopes: true, createdAt: true, lastUsedAt: true },
  }),
);

/** Rotation: create a replacement, deploy it, then revoke the old key. */
export const POST = route({ permission: "integration:manage", body: Create, audit: "apikey.create" }, async ({ actor, body }) => {
  if (actor.via !== "session") throw new ApiError(403, "FORBIDDEN", "API keys cannot mint keys");
  if (body.scopes.some((s) => !actor.permissions.includes(s))) throw new ApiError(403, "FORBIDDEN", "Scope exceeds your role");
  const secret = token("bp");
  const key = await db.apiKey.create({
    data: {
      workspaceId: actor.workspaceId, createdById: actor.userId, name: body.name,
      scopes: body.scopes, prefix: secret.slice(0, 10), hash: sha256(secret),
    },
  });
  return { id: key.id, secret };
});

export const DELETE = route(
  { permission: "integration:manage", query: z.object({ id: z.string().max(64) }), audit: "apikey.revoke" },
  async ({ actor, query }) => {
    mustAffect(await db.apiKey.updateMany({ where: { id: query.id, workspaceId: actor.workspaceId }, data: { revokedAt: new Date() } }));
  },
);
