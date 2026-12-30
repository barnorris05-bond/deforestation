"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Map,
  MapPin,
  ScanSearch,
  ShieldCheck,
} from "lucide-react";
import {
  ROLES,
  ROLE_PREVIEW_ORDER,
} from "@/lib/portalData";
import { usePortalAuth } from "@/state/portalAuth";
import type { RoleId } from "@/types/portal";

const ROLE_ICONS: Record<RoleId, ReactNode> = {
  command: <Map className="h-4 w-4" aria-hidden="true" />,
  analyst: <ScanSearch className="h-4 w-4" aria-hidden="true" />,
  ranger: <MapPin className="h-4 w-4" aria-hidden="true" />,
  auditor: <ShieldCheck className="h-4 w-4" aria-hidden="true" />,
};

export default function PortalRoleGrid() {
  const { session } = usePortalAuth();

  return (
    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
      {ROLE_PREVIEW_ORDER.map((roleId) => {
        const role = ROLES[roleId];
        const href = `/login?role=${roleId}&next=${encodeURIComponent(
          role.workspaceHref
        )}`;
        const isActiveSession = session?.roleId === roleId;
        return (
          <Link
            key={roleId}
            href={href}
            aria-label={`Sign in to ${role.displayName} (${role.roleTag})`}
            className="hud-glass group relative flex min-h-[126px] min-w-0 flex-col p-3 text-left transition-colors hover:border-[#2d5a43]/45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2D5A43]"
          >
            <span
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-px opacity-80"
              style={{
                background: `linear-gradient(90deg, transparent, ${role.accent}, transparent)`,
              }}
            />
            <span className="flex items-start justify-between gap-2">
              <span
                className="flex h-7 w-7 items-center justify-center border"
                style={{
                  borderColor: `${role.accent}55`,
                  backgroundColor: `${role.accent}12`,
                  color: role.accent,
                }}
              >
                {ROLE_ICONS[roleId]}
              </span>
              {isActiveSession ? (
                <span
                  className="border px-1.5 py-0.5 font-mono text-[7px] font-bold uppercase tracking-[0.08em]"
                  style={{
                    borderColor: `${role.accent}66`,
                    color: role.accent,
                  }}
                >
                  Active session
                </span>
              ) : (
                <ArrowUpRight
                  className="h-3.5 w-3.5 text-[#6F7D76] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#2D5A43]"
                  aria-hidden="true"
                />
              )}
            </span>
            <span className="mt-2.5 block font-mono text-[11px] font-bold leading-tight text-[#1A221E]">
              {role.displayName}
            </span>
            <span className="mt-1 block font-mono text-[8px] font-bold uppercase tracking-[0.1em] text-[#4A5751]">
              {role.loginCardSubtitle}
            </span>
            <span className="mt-1.5 block font-mono text-[8.5px] leading-relaxed text-[#4A5751]/70">
              {role.loginCardSummary}
            </span>
            <span className="mt-auto flex items-center justify-between gap-2 border-t border-[rgba(28,38,33,0.12)] pt-2.5 font-mono text-[8px] text-[#6F7D76]">
              <span className="truncate">{role.user}</span>
              <span className="inline-flex shrink-0 items-center gap-1 font-bold uppercase tracking-[0.08em] text-[#4A5751] group-hover:text-[#2D5A43]">
                Open gateway
                <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
              </span>
            </span>
          </Link>
        );
      })}
    </div>
  );
}
