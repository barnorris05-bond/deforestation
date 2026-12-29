import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { ApiError, assertSameOrigin, errorResponse } from "@/server/api";
import { sha256 } from "@/server/crypto";
import { db } from "@/server/db";
import { hashPassword } from "@/server/password";

export const dynamic = "force-dynamic";

const Accept = z.object({ token: z.string().max(100), name: z.string().min(1).max(100), password: z.string().min(12).max(200) });

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const input = Accept.parse(await req.json());
    const passwordHash = await hashPassword(input.password);
    await db.$transaction(async (tx) => {
      const invite = await tx.invite.findUnique({ where: { tokenHash: sha256(input.token) } });
      if (!invite || invite.acceptedAt || invite.expiresAt < new Date()) throw new ApiError(410, "INVITE_INVALID", "Invite expired or used");
      // An invite never changes an existing account's password.
      if (await tx.user.findUnique({ where: { email: invite.email } })) throw new ApiError(409, "ACCOUNT_EXISTS", "Account already exists");
      const user = await tx.user.create({ data: { email: invite.email, name: input.name, passwordHash } });
      await tx.membership.create({ data: { userId: user.id, workspaceId: invite.workspaceId, role: invite.role } });
      await tx.invite.update({ where: { id: invite.id }, data: { acceptedAt: new Date() } });
    });
    return NextResponse.json({ ok: true, data: null });
  } catch (error) {
    return errorResponse(error, randomUUID());
  }
}
