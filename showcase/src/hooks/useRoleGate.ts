"use client";
import { createContext, createElement, useCallback, useContext, type ReactNode } from "react";
import { can, type Permission, type Role } from "@/config/rbac";

const RoleContext = createContext<Role>("viewer");

export function RoleProvider({ role, children }: { role: Role; children: ReactNode }) {
  return createElement(RoleContext.Provider, { value: role }, children);
}

export function useRoleGate() {
  const role = useContext(RoleContext);
  const allows = useCallback((permission: Permission) => can(role, permission), [role]);
  return { role, can: allows };
}
