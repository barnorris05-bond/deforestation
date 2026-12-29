import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { isRole, type Role } from "@/config/rbac";

export const SESSION_COOKIE = "bp_session";

export interface Session {
  userId: string;
  workspaceId: string;
  workspaceName: string;
  role: Role;
  exp: number;
}

function secret(): string {
  const value = process.env.SESSION_SECRET;
  if (!value || value.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters");
  return value;
}

const sign = (payload: string): Buffer => createHmac("sha256", secret()).update(payload).digest();

export function encodeSession(session: Session): string {
  const payload = Buffer.from(JSON.stringify(session)).toString("base64url");
  return `${payload}.${sign(payload).toString("base64url")}`;
}

export function decodeSession(token: string): Session | null {
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;
  const expected = sign(payload);
  const received = Buffer.from(signature, "base64url");
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) return null;
  let data: Partial<Session>;
  try {
    data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Partial<Session>;
  } catch {
    return null;
  }
  if (!data.userId || !data.workspaceId || !data.workspaceName || !isRole(data.role)) return null;
  if (typeof data.exp !== "number" || data.exp * 1000 <= Date.now()) return null;
  return data as Session;
}

export function getSession(): Session | null {
  const token = cookies().get(SESSION_COOKIE)?.value;
  return token ? decodeSession(token) : null;
}
