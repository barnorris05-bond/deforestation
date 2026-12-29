import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { z, ZodError } from "zod";
import { can, PERMISSIONS, type Permission, type Role } from "@/config/rbac";
import { db } from "./db";
import { sha256 } from "./crypto";
import { hit } from "./rateLimit";
import { getSession } from "./session";

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) {
    super(message);
  }
}

export interface Actor {
  userId: string;
  workspaceId: string;
  role: Role;
  via: "session" | "apiKey";
  permissions: Permission[];
  ip: string;
}

export class Page<T> {
  constructor(public items: T[], public nextCursor: string | null) {}
}

export const pageQuery = z.object({
  cursor: z.string().max(64).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export function toPage<T extends { id: string }>(rows: T[], limit: number): Page<T> {
  const items = rows.slice(0, limit);
  return new Page(items, rows.length > limit ? items[items.length - 1]!.id : null);
}

export const cursorArgs = (q: { cursor?: string; limit: number }) => ({
  take: q.limit + 1,
  ...(q.cursor ? { cursor: { id: q.cursor }, skip: 1 } : {}),
});

function clientIp(req: NextRequest): string {
  if (process.env.TRUST_PROXY !== "true") return "direct";
  return req.headers.get("x-forwarded-for")?.split(",").pop()?.trim() || "unknown";
}

export function assertSameOrigin(req: NextRequest) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return;
  if (req.headers.get("origin") !== process.env.APP_ORIGIN || req.headers.get("x-bp-csrf") !== "1") {
    throw new ApiError(403, "CSRF_REJECTED", "Cross-origin request rejected");
  }
}

export async function requireActor(req: NextRequest): Promise<Actor> {
  const ip = clientIp(req);
  const bearer = req.headers.get("authorization")?.match(/^Bearer (bp_[\w-]+)$/)?.[1];
  if (bearer) {
    const key = await db.apiKey.findUnique({ where: { hash: sha256(bearer) } });
    if (!key || key.revokedAt) throw new ApiError(401, "UNAUTHENTICATED", "Invalid API key");
    const member = await db.membership.findUnique({
      where: { userId_workspaceId: { userId: key.createdById, workspaceId: key.workspaceId } },
    });
    if (!member) throw new ApiError(401, "UNAUTHENTICATED", "Key owner is no longer a member");
    await db.apiKey.update({ where: { id: key.id }, data: { lastUsedAt: new Date() } });
    const permissions = PERMISSIONS.filter((p) => key.scopes.includes(p) && can(member.role, p));
    return { userId: key.createdById, workspaceId: key.workspaceId, role: member.role, via: "apiKey", permissions, ip };
  }
  assertSameOrigin(req);
  const session = getSession();
  if (!session) throw new ApiError(401, "UNAUTHENTICATED", "Sign in required");
  // Role is read from the database so demotion and removal apply immediately.
  const member = await db.membership.findUnique({
    where: { userId_workspaceId: { userId: session.userId, workspaceId: session.workspaceId } },
    include: { workspace: { select: { policies: true } } },
  });
  if (!member) throw new ApiError(401, "UNAUTHENTICATED", "Membership revoked");
  const allow = (member.workspace.policies as { ipAllowlist?: string[] }).ipAllowlist ?? [];
  if (allow.length && !allow.includes(ip)) throw new ApiError(403, "IP_BLOCKED", "Address not allowed by policy");
  const permissions = PERMISSIONS.filter((p) => can(member.role, p));
  return { userId: session.userId, workspaceId: session.workspaceId, role: member.role, via: "session", permissions, ip };
}

export function errorResponse(error: unknown, requestId: string) {
  let status = 500;
  let code = "INTERNAL";
  let message = "Unexpected error";
  let details: unknown;
  if (error instanceof ApiError) ({ status, code, message, details } = error);
  else if (error instanceof ZodError) [status, code, message, details] = [422, "VALIDATION_FAILED", "Invalid input", error.flatten()];
  else if (error instanceof SyntaxError) [status, code, message] = [400, "BAD_JSON", "Malformed JSON"];
  else if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") [status, code, message] = [409, "CONFLICT", "Record already exists"];
    if (error.code === "P2025") [status, code, message] = [404, "NOT_FOUND", "Record not found"];
    if (error.code === "P2034") [status, code, message] = [409, "CONFLICT", "Concurrent update, retry"];
  }
  if (status === 500) console.error(requestId, error);
  return NextResponse.json({ ok: false, error: { code, message, details, requestId } }, { status });
}

type Params = Record<string, string>;
type Schema<T> = z.ZodType<T, z.ZodTypeDef, unknown>;

interface Options<B, Q> {
  permission: Permission;
  body?: Schema<B>;
  query?: Schema<Q>;
  audit?: string;
  perMinute?: number;
}

export function route<B = undefined, Q = undefined>(
  options: Options<B, Q>,
  handler: (ctx: { actor: Actor; body: B; query: Q; params: Params; req: NextRequest }) => Promise<unknown>,
) {
  return async (req: NextRequest, context: { params?: Params }) => {
    const requestId = randomUUID();
    const params = context.params ?? {};
    try {
      const actor = await requireActor(req);
      if (!actor.permissions.includes(options.permission)) {
        throw new ApiError(403, "FORBIDDEN", `Requires ${options.permission}`);
      }
      const allowed = await hit(`api:${actor.workspaceId}:${actor.userId}:${req.method}:${req.nextUrl.pathname}`, options.perMinute ?? 120, 60);
      if (!allowed) throw new ApiError(429, "RATE_LIMITED", "Too many requests");
      const body = options.body ? options.body.parse(await req.json()) : (undefined as B);
      const query = options.query ? options.query.parse(Object.fromEntries(req.nextUrl.searchParams)) : (undefined as Q);
      const result = await handler({ actor, body, query, params, req });
      if (options.audit) {
        await db.auditLog.create({
          data: {
            workspaceId: actor.workspaceId,
            actorId: actor.userId,
            action: options.audit,
            target: params.id ?? req.nextUrl.pathname,
            ip: actor.ip,
          },
        });
      }
      if (result instanceof Response) return result;
      if (result instanceof Page) return NextResponse.json({ ok: true, data: result.items, meta: { nextCursor: result.nextCursor } });
      return NextResponse.json({ ok: true, data: result ?? null });
    } catch (error) {
      return errorResponse(error, requestId);
    }
  };
}

export function mustAffect(result: { count: number }) {
  if (result.count === 0) throw new ApiError(404, "NOT_FOUND", "Record not found");
  return result;
}
