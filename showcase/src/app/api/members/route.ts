import { z } from "zod";
import { ApiError, route } from "@/server/api";
import { sha256, token } from "@/server/crypto";
import { db } from "@/server/db";

export const dynamic = "force-dynamic";

const Invite = z.object({
  email: z.string().email().max(254).transform((e) => e.toLowerCase()),
  role: z.enum(["owner", "admin", "builder", "analyst", "viewer"]),
});

export const GET = route({ permission: "member:manage" }, async ({ actor }) => {
  const [members, invites] = await Promise.all([
    db.membership.findMany({
      where: { workspaceId: actor.workspaceId },
      include: { user: { select: { name: true, email: true } } },
    }),
    db.invite.findMany({
      where: { workspaceId: actor.workspaceId, acceptedAt: null },
      select: { id: true, email: true, role: true, expiresAt: true },
    }),
  ]);
  return { members, invites };
});

export const POST = route({ permission: "member:manage", body: Invite, audit: "member.invite", perMinute: 10 }, async ({ actor, body }) => {
  if (body.role === "owner" && actor.role !== "owner") throw new ApiError(403, "FORBIDDEN", "Only owners invite owners");
  const raw = token("inv");
  const data = { role: body.role, tokenHash: sha256(raw), expiresAt: new Date(Date.now() + 72 * 3_600_000), acceptedAt: null };
  await db.invite.upsert({
    where: { workspaceId_email: { workspaceId: actor.workspaceId, email: body.email } },
    update: data,
    create: { ...data, email: body.email, workspaceId: actor.workspaceId },
  });
  return { token: raw };
});
