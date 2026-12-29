import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { ApiError, assertSameOrigin, errorResponse } from "@/server/api";
import { db } from "@/server/db";
import { hashPassword, verifyPassword } from "@/server/password";
import { hit } from "@/server/rateLimit";
import { encodeSession, SESSION_COOKIE } from "@/server/session";

export const dynamic = "force-dynamic";

const Login = z.object({ email: z.string().email().max(254), password: z.string().min(1).max(200) });
const dummyHash = hashPassword("timing-equalizer");

export async function POST(req: NextRequest) {
  const requestId = randomUUID();
  try {
    assertSameOrigin(req);
    const { email, password } = Login.parse(await req.json());
    const normalized = email.toLowerCase();
    if (!(await hit(`login:${normalized}`, Number(process.env.LOGIN_LIMIT ?? 10), 900))) throw new ApiError(429, "RATE_LIMITED", "Try again later");
    const user = await db.user.findUnique({
      where: { email: normalized },
      include: { memberships: { include: { workspace: true }, take: 1 } },
    });
    const valid = await verifyPassword(password, user?.passwordHash ?? (await dummyHash));
    const member = user?.memberships[0];
    if (!user || !valid || !member) throw new ApiError(401, "BAD_CREDENTIALS", "Email or password is incorrect");
    const hours = (member.workspace.policies as { sessionHours?: number }).sessionHours ?? 8;
    const res = NextResponse.json({ ok: true, data: null });
    res.cookies.set(
      SESSION_COOKIE,
      encodeSession({
        userId: user.id,
        workspaceId: member.workspaceId,
        workspaceName: member.workspace.name,
        role: member.role,
        exp: Math.floor(Date.now() / 1000) + hours * 3600,
      }),
      { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: hours * 3600 },
    );
    return res;
  } catch (error) {
    return errorResponse(error, requestId);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const res = NextResponse.json({ ok: true, data: null });
    res.cookies.delete(SESSION_COOKIE);
    return res;
  } catch (error) {
    return errorResponse(error, randomUUID());
  }
}
