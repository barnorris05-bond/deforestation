"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import CanopyEmblem from "@/components/portal/CanopyEmblem";
import PortalFooter from "@/components/portal/PortalFooter";
import PortalHeader from "@/components/portal/PortalHeader";
import { getJson } from "@/lib/apiClient";
import { ROLES } from "@/lib/portalData";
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
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#040807] px-4 text-center">
        <CanopyEmblem size={40} className="text-[#10B981]" />
        <div>
          <p className="telemetry-kicker text-[#10B981]">
            CANOPY // GFW SESSION GATE
          </p>
          <p className="mt-2 font-mono text-[11px] text-[#64748B]" role="status">
            {hydrated
              ? "Session required. Opening the role gateway..."
              : "Restoring session..."}
          </p>
        </div>
        <Link
          href="/login"
          className="border border-white/15 px-3 py-2 font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[#F0FDF4] hover:border-[#10B981]/45 hover:text-[#10B981]"
        >
          Open role gateway
        </Link>
        {session && (
          <p className="font-mono text-[10px] text-[#64748B]">
            {ROLES[session.roleId].displayName}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="portal-surface flex min-h-screen flex-col bg-[#040807] text-[#F0FDF4]">
      <PortalHeader
        health={health}
        healthLoading={healthLoading}
        healthError={healthError}
        onRefreshHealth={loadHealth}
      />
      <main className="relative z-10 mx-auto w-full max-w-[1600px] flex-1 px-3 py-5 sm:px-5 sm:py-6">
        {children}
      </main>
      <PortalFooter health={health} healthLoading={healthLoading} />
    </div>
  );
}
