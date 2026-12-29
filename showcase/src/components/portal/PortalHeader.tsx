"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowUpRight, Bell, LogOut, RefreshCw } from "lucide-react";
import CanopyEmblem from "@/components/portal/CanopyEmblem";
import StatusBadge from "@/components/portal/StatusBadge";
import WorkspaceSwitcher from "@/components/portal/WorkspaceSwitcher";
import { getRoleNavigation } from "@/lib/permissions";
import { ROLES } from "@/lib/portalData";
import { useOperationalState } from "@/lib/useOperationalState";
import { usePortalAuth } from "@/state/portalAuth";
import type { HealthStatus } from "@/types/metrics";

interface PortalHeaderProps {
  health: HealthStatus | null;
  healthLoading: boolean;
  healthError: string | null;
  onRefreshHealth: () => void;
}

function initials(name: string): string {
  const parts = name
    .replace(/\./g, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "—";
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

export default function PortalHeader({
  health,
  healthLoading,
  healthError,
  onRefreshHealth,
}: PortalHeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { session, logout } = usePortalAuth();
  const { state } = useOperationalState();

  if (!session) return null;
  const role = ROLES[session.roleId];
  const navItems = getRoleNavigation(session.roleId);
  const pendingAlerts = state.dispatchedAlerts.filter(
    (alert) => alert.status !== "VERIFIED"
  ).length;
  const totalAlerts = state.dispatchedAlerts.length;

  const healthTone = healthLoading
    ? "muted"
    : health?.status === "ok"
      ? "live"
      : health
        ? "warn"
        : "error";
  const healthLabel = healthLoading
    ? "CHECKING API"
    : health?.status === "ok"
      ? "API LIVE"
      : health
        ? "API DEGRADED"
        : "API OFFLINE";

  const handleLogout = () => {
    logout();
    router.replace("/");
  };

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#040807]/92 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-3 px-3 py-2.5 sm:px-5">
        <Link
          href="/"
          className="group flex shrink-0 items-center gap-2.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#10B981]"
          aria-label="CANOPY GFW operational intelligence cloud. Back to overview."
        >
          <CanopyEmblem
            size={28}
            className="text-[#10B981] transition-transform duration-500 group-hover:rotate-45"
          />
          <span className="leading-none">
            <span className="block font-mono text-[11px] font-bold tracking-[0.16em] text-[#F0FDF4]">
              CANOPY <span className="text-[#10B981]">{"//"}</span> GFW
            </span>
            <span className="mt-1 hidden font-mono text-[8px] font-medium tracking-[0.14em] text-[#64748B] lg:block">
              OPERATIONAL INTELLIGENCE CLOUD
            </span>
          </span>
        </Link>

        <nav
          aria-label={`${role.displayName} navigation`}
          className="hidden min-w-0 flex-1 items-center justify-center gap-0.5 lg:flex"
        >
          {navItems.map((item, idx) => {
            const active = idx === 0 && pathname.startsWith(role.workspaceHref);
            return (
              <Link
                key={item.id}
                href={item.id}
                aria-current={active ? "page" : undefined}
                className={`whitespace-nowrap border px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.08em] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#10B981] ${
                  active
                    ? "border-[#10B981]/45 bg-[#10B981]/[0.09] text-[#6EE7B7]"
                    : "border-transparent text-[#64748B] hover:border-white/12 hover:text-[#F0FDF4]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <Link
            href={
              session.roleId === "ranger"
                ? "/portal/ranger#inbox-heading"
                : session.roleId === "command"
                  ? "/portal/command#queue-heading"
                  : role.workspaceHref
            }
            title={`Local alert queue: ${pendingAlerts} pending / ${totalAlerts} dispatched`}
            aria-label={`Alert counter: ${pendingAlerts} pending, ${totalAlerts} total dispatched`}
            className="hidden h-8 items-center gap-1.5 border border-white/10 bg-white/[0.03] px-2 font-mono text-[9px] font-bold uppercase tracking-[0.08em] text-[#B7C1BC] transition-colors hover:border-[#F59E0B]/45 hover:text-[#FCD34D] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#10B981] md:inline-flex"
          >
            <Bell className="h-3 w-3 text-[#F59E0B]" aria-hidden="true" />
            <span>{pendingAlerts}</span>
            <span className="text-[#64748B]">/ {totalAlerts}</span>
          </Link>

          <button
            type="button"
            onClick={onRefreshHealth}
            title={
              healthError
                ? `${healthError} Click to retry.`
                : "Refresh API health status"
            }
            className="group inline-flex items-center gap-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#10B981]"
            aria-label="Refresh API health status"
          >
            <StatusBadge tone={healthTone} dot>
              <span className="hidden sm:inline">{healthLabel}</span>
              <span className="sm:hidden">{health?.status === "ok" ? "LIVE" : "API"}</span>
            </StatusBadge>
            <RefreshCw
              className={`h-3 w-3 text-[#64748B] transition-colors group-hover:text-[#F0FDF4] ${
                healthLoading ? "animate-spin motion-reduce:animate-none" : ""
              }`}
            />
          </button>

          <div className="hidden xl:block">
            <WorkspaceSwitcher compact />
          </div>

          <div
            className="flex items-center gap-2 border border-white/10 bg-white/[0.03] px-2 py-1"
            title={`${session.user} · ${role.displayName}`}
          >
            <span
              className="flex h-6 w-6 items-center justify-center border font-mono text-[9px] font-bold"
              style={{
                borderColor: `${role.accent}55`,
                color: role.accent,
                backgroundColor: `${role.accent}12`,
              }}
              aria-hidden="true"
            >
              {initials(session.user)}
            </span>
            <span className="hidden leading-tight md:block">
              <span className="block font-mono text-[10px] font-bold text-[#F0FDF4]">
                {session.user}
              </span>
              <span className="block font-mono text-[8px] uppercase tracking-[0.1em] text-[#64748B]">
                {role.shortName}
              </span>
            </span>
          </div>

          <Link
            href="/"
            className="hidden h-8 items-center gap-1 border border-white/10 px-2 font-mono text-[9px] font-bold uppercase tracking-[0.1em] text-[#B7C1BC] transition-colors hover:border-[#10B981]/40 hover:text-[#10B981] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#10B981] sm:inline-flex"
          >
            Overview
            <ArrowUpRight className="h-3 w-3" />
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex h-8 items-center gap-1.5 border border-white/10 px-2 font-mono text-[9px] font-bold uppercase tracking-[0.1em] text-[#B7C1BC] transition-colors hover:border-[#F43F5E]/50 hover:text-[#FDA4AF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#10B981]"
            aria-label={`Sign out ${session.user}`}
          >
            <LogOut className="h-3 w-3" />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </div>

      <nav
        aria-label={`${role.displayName} navigation mobile`}
        className="flex items-center gap-1 overflow-x-auto border-t border-white/[0.06] px-3 py-1.5 lg:hidden"
      >
        {navItems.map((item, idx) => {
          const active = idx === 0 && pathname.startsWith(role.workspaceHref);
          return (
            <Link
              key={item.id}
              href={item.id}
              aria-current={active ? "page" : undefined}
              className={`whitespace-nowrap border px-2.5 py-1 font-mono text-[9px] font-bold uppercase tracking-[0.08em] ${
                active
                  ? "border-[#10B981]/45 bg-[#10B981]/[0.09] text-[#6EE7B7]"
                  : "border-transparent text-[#64748B]"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
        <div className="ml-auto shrink-0 xl:hidden">
          <WorkspaceSwitcher compact />
        </div>
      </nav>
    </header>
  );
}
