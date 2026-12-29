"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import CanopyEmblem from "@/components/portal/CanopyEmblem";
import PortalFooter from "@/components/portal/PortalFooter";
import PortalHeader from "@/components/portal/PortalHeader";
import WorkspaceSwitcher from "@/components/portal/WorkspaceSwitcher";
import { getJson } from "@/lib/apiClient";
import { canAccessWorkspace, getRolePermissions } from "@/lib/permissions";
import { ROLES, getWorkspace } from "@/lib/portalData";
import { describeApiError, validateHealth } from "@/lib/validation";
import { usePortalAuth } from "@/state/portalAuth";
import type { HealthStatus } from "@/types/metrics";
import type { RoleId } from "@/types/portal";

function roleFromPath(pathname: string): RoleId {
  if (pathname.startsWith("/portal/analyst")) return "analyst";
  if (pathname.startsWith("/portal/ranger")) return "ranger";
  if (pathname.startsWith("/portal/auditor")) return "auditor";
  return "command";
}

export default function PortalShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { session, hydrated } = usePortalAuth();
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);
  const [healthError, setHealthError] = useState<string | null>(null);

  const loadHealth = useCallback(() => {
    setHealthLoading(true);
    setHealthError(null);
    getJson("/api/health", { validate: validateHealth, timeoutMs: 7000 })
      .then((data) => {
        setHealth(data);
      })
      .catch((error: unknown) => {
        setHealth(null);
        setHealthError(describeApiError(error));
      })
      .finally(() => {
        setHealthLoading(false);
      });
  }, []);

  useEffect(() => {
    loadHealth();
  }, [loadHealth]);

  useEffect(() => {
    if (!hydrated || session) return;
    const role = roleFromPath(pathname);
    const nextParam =
      pathname.startsWith("/portal/")
        ? `&next=${encodeURIComponent(pathname)}`
        : "";
    router.replace(`/login?role=${role}${nextParam}`);
  }, [hydrated, session, pathname, router]);

  if (!hydrated || !session) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#11181C] px-4 text-center">
        <CanopyEmblem size={40} className="text-[#85B294]" />
        <div>
          <p className="telemetry-kicker text-[#85B294]">
            CANOPY // GFW SESSION GATE
          </p>
          <p className="mt-2 font-mono text-[11px] text-[#76857F]" role="status">
            {hydrated
              ? "Session required. Opening the role gateway..."
              : "Restoring session..."}
          </p>
        </div>
        <Link
          href="/login"
          className="border border-white/15 px-3 py-2 font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[#EEF2F0] hover:border-[#85B294]/45 hover:text-[#85B294]"
        >
          Open role gateway
        </Link>

      </div>
    );
  }

  const routeRole = roleFromPath(pathname);
  const activeRole = ROLES[session.roleId];
  const requestedWorkspace = getWorkspace(routeRole);
  const authorized = canAccessWorkspace(session.roleId, routeRole);
  const permissions = getRolePermissions(session.roleId);

  return (
    <div className="portal-surface flex min-h-screen flex-col bg-[#11181C] text-[#EEF2F0]">
      <PortalHeader
        health={health}
        healthLoading={healthLoading}
        healthError={healthError}
        onRefreshHealth={loadHealth}
      />

      <div className="border-b border-white/[0.06] bg-[#11181C]/80">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2 px-3 py-2 font-mono text-[9px] text-[#76857F] sm:px-5">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5">
            <Link href="/" className="hover:text-[#85B294]">
              CANOPY // GFW
            </Link>
            <span aria-hidden="true">/</span>
            <span>Portal</span>
            <span aria-hidden="true">/</span>
            <span className="font-bold text-[#EEF2F0]">
              {requestedWorkspace.title}
            </span>
          </nav>
          <div className="flex flex-wrap items-center gap-2">
            <span>
              Role:{" "}
              <strong style={{ color: activeRole.accent }}>
                {activeRole.displayName}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {permissions.length} demo permissions · client-side RBAC
            </span>
          </div>
        </div>
      </div>

      <main className="relative z-10 mx-auto w-full max-w-[1600px] flex-1 px-3 py-5 sm:px-5 sm:py-6">
        {authorized ? (
          children
        ) : (
          <section
            aria-labelledby="restricted-heading"
            className="portal-panel mx-auto max-w-2xl p-6"
          >
            <div className="flex items-start gap-3">
              <ShieldAlert
                className="mt-0.5 h-5 w-5 shrink-0 text-[#D4A359]"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="telemetry-kicker text-[#D4A359]">
                  ROLE ACCESS RESTRICTED (DEMO GATE)
                </p>
                <h1
                  id="restricted-heading"
                  className="mt-1 font-display text-xl font-bold uppercase tracking-[0.03em] text-[#EEF2F0]"
                >
                  {requestedWorkspace.title} is outside {activeRole.displayName}
                </h1>
                <p className="mt-2 font-mono text-[11px] leading-relaxed text-[#C2D5C9]">
                  You are currently signed in as{" "}
                  <strong className="text-[#EEF2F0]">{session.user}</strong> (
                  {activeRole.displayName}). Direct route access to{" "}
                  <code className="text-[#EEF2F0]">{pathname}</code> is
                  restricted by the frontend demonstration role configuration.
                  Note: client-side role enforcement is not server-side
                  security.
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <Link
                    href={activeRole.workspaceHref}
                    className="portal-btn-primary text-[10px]"
                  >
                    Return to {activeRole.shortName} workspace
                  </Link>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-[#76857F]">
                      Or switch demo role:
                    </span>
                    <WorkspaceSwitcher />
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}
      </main>
      <PortalFooter health={health} healthLoading={healthLoading} />
    </div>
  );
}
