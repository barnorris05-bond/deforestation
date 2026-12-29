import { z } from "zod";
import { mustAffect, route } from "@/server/api";
import { encrypt } from "@/server/crypto";
import { db } from "@/server/db";
import { PROVIDERS } from "@/server/providers";

export const dynamic = "force-dynamic";

const Upsert = z.object({ provider: z.enum(["firecrawl", "attio", "leadmagic", "millionverifier"]), secret: z.string().min(8).max(500) });
const SAFE = { id: true, provider: true, baseUrl: true, status: true, testedAt: true } as const;

export const GET = route({ permission: "integration:manage" }, ({ actor }) =>
  db.mcpConnection.findMany({ where: { workspaceId: actor.workspaceId }, select: SAFE }),
);

export const POST = route({ permission: "integration:manage", body: Upsert, audit: "connection.save" }, ({ actor, body }) => {
  const data = { baseUrl: PROVIDERS[body.provider].baseUrl, secretCipher: encrypt(body.secret), status: "untested" };
  return db.mcpConnection.upsert({
    where: { workspaceId_provider: { workspaceId: actor.workspaceId, provider: body.provider } },
    update: data,
    create: { ...data, workspaceId: actor.workspaceId, provider: body.provider },
    select: SAFE,
  });
});

export const DELETE = route(
  { permission: "integration:manage", query: z.object({ id: z.string().max(64) }), audit: "connection.delete" },
  async ({ actor, query }) => {
    mustAffect(await db.mcpConnection.deleteMany({ where: { id: query.id, workspaceId: actor.workspaceId } }));
  },
);
