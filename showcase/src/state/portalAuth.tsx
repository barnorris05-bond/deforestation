"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  DEMO_PASSKEY,
  ROLES,
  SESSION_STORAGE_KEY,
  isRoleId,
} from "@/lib/portalData";
import type { AuthResult, PortalSession, RoleId } from "@/types/portal";

interface PortalAuthContextValue {
  session: PortalSession | null;
  hydrated: boolean;
  loginAsRole: (roleId: RoleId) => PortalSession;
  loginWithCredentials: (
    email: string,
    password: string,
    roleId: RoleId
  ) => Promise<AuthResult>;
  switchRole: (roleId: RoleId) => PortalSession | null;
  logout: () => void;
}

const PortalAuthContext = createContext<PortalAuthContextValue | null>(null);

function buildSession(roleId: RoleId): PortalSession {
  const profile = ROLES[roleId];
  return {
    version: 1,
    roleId,
    user: profile.user,
    email: profile.email,
    signedInAt: new Date().toISOString(),
  };
}

function readStoredSession(): PortalSession | null {
  if (typeof window === "undefined") return null;
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) {
      throw new Error("invalid session shape");
    }
    const record = value as Record<string, unknown>;
    if (
      record.version !== 1 ||
      !isRoleId(record.roleId) ||
      typeof record.signedInAt !== "string"
    ) {
      throw new Error("invalid session fields");
    }
    const profile = ROLES[record.roleId];
    if (record.email !== profile.email || record.user !== profile.user) {
      throw new Error("session identity mismatch");
    }
    return {
      version: 1,
      roleId: record.roleId,
      user: profile.user,
      email: profile.email,
      signedInAt: record.signedInAt,
    };
  } catch {
    try {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // Ignore storage access failure.
    }
    return null;
  }
}

function persistSession(session: PortalSession | null): void {
  if (typeof window === "undefined") return;
  try {
    if (session === null) {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    } else {
      window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // The in-memory session still works when browser storage is unavailable.
  }
}

export function PortalAuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<PortalSession | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setSession(readStoredSession());
    setHydrated(true);

    const handleStorage = (event: StorageEvent) => {
      if (event.key !== SESSION_STORAGE_KEY && event.key !== null) return;
      setSession(readStoredSession());
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const loginAsRole = useCallback((roleId: RoleId): PortalSession => {
    const next = buildSession(roleId);
    persistSession(next);
    setSession(next);
    return next;
  }, []);

  const loginWithCredentials = useCallback(
    async (
      email: string,
      password: string,
      roleId: RoleId
    ): Promise<AuthResult> => {
      if (!isRoleId(roleId)) {
        return { ok: false, error: "Select a valid portal role." };
      }
      const profile = ROLES[roleId];
      if (email.trim().toLowerCase() !== profile.email.toLowerCase()) {
        return {
          ok: false,
          error: `Use the demo email shown for ${profile.loginCardTitle}.`,
        };
      }
      if (password !== DEMO_PASSKEY) {
        return {
          ok: false,
          error: "Invalid demo passkey. Use the demonstration passkey shown below.",
        };
      }
      const next = buildSession(roleId);
      persistSession(next);
      setSession(next);
      return { ok: true, session: next };
    },
    []
  );

  const switchRole = useCallback(
    (roleId: RoleId): PortalSession | null => {
      if (!session || !isRoleId(roleId)) return null;
      if (session.roleId === roleId) return session;
      const profile = ROLES[roleId];
      const next: PortalSession = {
        ...session,
        roleId,
        user: profile.user,
        email: profile.email,
      };
      persistSession(next);
      setSession(next);
      return next;
    },
    [session]
  );

  const logout = useCallback(() => {
    persistSession(null);
    setSession(null);
  }, []);

  const value = useMemo<PortalAuthContextValue>(
    () => ({
      session,
      hydrated,
      loginAsRole,
      loginWithCredentials,
      switchRole,
      logout,
    }),
    [session, hydrated, loginAsRole, loginWithCredentials, switchRole, logout]
  );

  return (
    <PortalAuthContext.Provider value={value}>
      {children}
    </PortalAuthContext.Provider>
  );
}

export function usePortalAuth(): PortalAuthContextValue {
  const context = useContext(PortalAuthContext);
  if (!context) {
    throw new Error("usePortalAuth must be used inside PortalAuthProvider.");
  }
  return context;
}
