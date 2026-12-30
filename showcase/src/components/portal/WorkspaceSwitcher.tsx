"use client";

import { useRouter } from "next/navigation";
import { ROLES, ROLE_PREVIEW_ORDER } from "@/lib/portalData";
import { usePortalAuth } from "@/state/portalAuth";
import type { RoleId } from "@/types/portal";

interface WorkspaceSwitcherProps {
  className?: string;
  compact?: boolean;
}

/**
 * Switches the active demo role and opens that role's workspace.
 * The session is preserved; only the active profile changes.
 */
export default function WorkspaceSwitcher({
  className = "",
  compact = false,
}: WorkspaceSwitcherProps) {
  const router = useRouter();
  const { session, switchRole } = usePortalAuth();
  if (!session) return null;

  const handleChange = (roleId: RoleId) => {
    if (roleId === session.roleId) return;
    const next = switchRole(roleId);
    if (next) router.push(ROLES[next.roleId].workspaceHref);
  };

  return (
    <label className={`inline-flex items-center ${className}`}>
      <span className="sr-only">Switch active role and workspace</span>
      <select
        value={session.roleId}
        onChange={(event) => handleChange(event.target.value as RoleId)}
        aria-label="Switch active role and workspace"
        className={`h-8 cursor-pointer border border-[rgba(28,38,33,0.15)] bg-[#fbfaf7] px-2 font-mono text-[9px] font-bold uppercase tracking-[0.1em] text-[#1A221E] outline-none transition-colors hover:border-[#2D5A43]/45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2D5A43] ${
          compact ? "max-w-[118px]" : ""
        }`}
      >
        {ROLE_PREVIEW_ORDER.map((roleId) => {
          const role = ROLES[roleId];
          return (
            <option key={roleId} value={roleId}>
              {compact ? role.shortName : `${role.displayName} / ${role.shortName}`}
            </option>
          );
        })}
      </select>
    </label>
  );
}
