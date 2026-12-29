import { z } from "zod";
import { route } from "@/server/api";
import { sha256 } from "@/server/crypto";
import { db } from "@/server/db";

export const dynamic = "force-dynamic";

const Create = z.object({
  source: z.string().min(1).max(100),
  items: z.array(z.object({ key: z.string().max(500), value: z.string().max(4000) })).max(10_000),
});

export const GET = route({ permission: "app:read" }, ({ actor }) =>
  db.snapshot.findMany({
    where: { workspaceId: actor.workspaceId },
    select: { id: true, source: true, hash: true, takenAt: true },
    orderBy: { takenAt: "desc" },
    take: 200,
  }),
);

export const POST = route({ permission: "config:write", body: Create }, ({ actor, body }) =>
  db.snapshot.create({
    data: { ...body, workspaceId: actor.workspaceId, hash: sha256(JSON.stringify(body.items)) },
    select: { id: true, hash: true, takenAt: true },
  }),
);
