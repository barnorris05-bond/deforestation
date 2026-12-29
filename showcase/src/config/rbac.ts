export const ROLES = ["owner", "admin", "builder", "analyst", "viewer"] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = [
  "app:read",
  "project:write",
  "run:execute",
  "config:write",
  "data:export",
  "asset:write",
  "member:manage",
  "integration:manage",
  "billing:manage",
  "audit:read",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const BUILDER: Permission[] = ["app:read", "project:write", "run:execute", "config:write", "data:export", "asset:write"];

export const ROLE_PERMISSIONS: Record<Role, ReadonlySet<Permission>> = {
  owner: new Set(PERMISSIONS),
  admin: new Set(PERMISSIONS.filter((p) => p !== "billing:manage")),
  builder: new Set(BUILDER),
  analyst: new Set<Permission>(["app:read", "data:export"]),
  viewer: new Set<Permission>(["app:read"]),
};

export function can(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].has(permission);
}

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}
