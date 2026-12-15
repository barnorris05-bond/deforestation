import Link from "next/link";
import {
  ArrowUpRight,
  Map,
  MapPin,
  ScanSearch,
  ShieldCheck,
} from "lucide-react";
import type { ReactNode } from "react";
import { ROLES } from "@/lib/portalData";
import type { RoleId } from "@/types/portal";

const ROLE_ICONS: Record<RoleId, ReactNode> = {
  command: <Map className="h-4 w-4" />,
  analyst: <ScanSearch className="h-4 w-4" />,
  ranger: <MapPin className="h-4 w-4" />,
  auditor: <ShieldCheck className="h-4 w-4" />,
};

interface RoleCardProps {
  roleId: RoleId;
  index?: number;
  compact?: boolean;
}

export default function RoleCard({
  roleId,
  index,
  compact = false,
}: RoleCardProps) {
  const role = ROLES[roleId];
  const previewTitle = roleId === "ranger" ? "Field Ranger" : role.displayName;

  return (
    <Link
      href={`/login?role=${roleId}`}
      className={`group relative flex flex-col border border-white/[0.1] bg-[#060B09]/90 transition-colors hover:border-white/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00FF88] ${
        compact ? "p-4" : "p-4 sm:p-5"
      }`}
      style={{ borderTopColor: `${role.accent}66` }}
    >
      <span
        aria-hidden="true"
        className="absolute left-0 top-0 h-full w-px opacity-60 transition-opacity group-hover:opacity-100"
        style={{ backgroundColor: role.accent }}
      />
      <div className="flex items-start justify-between gap-3">
        <div
          className="flex h-8 w-8 items-center justify-center border"
          style={{
            borderColor: `${role.accent}55`,
            backgroundColor: `${role.accent}12`,
            color: role.accent,
          }}
        >
          {ROLE_ICONS[roleId]}
        </div>
        {typeof index === "number" && (
          <span className="font-mono text-[10px] font-bold tracking-[0.16em] text-[#8A938E]">
            {String(index + 1).padStart(2, "0")}
          </span>
        )}
      </div>

      <h3 className="mt-3 font-display text-base font-bold uppercase tracking-[0.04em] text-[#F5F5F7]">
        {previewTitle}
      </h3>
      <p className="mt-0.5 font-mono text-[9px] font-bold uppercase tracking-[0.13em] text-[#8A938E]">
        {role.loginCardSubtitle}
      </p>
      <p className="mt-2 flex-1 font-mono text-[10px] leading-relaxed text-[#A7B1AC]">
        {transitionSummary(roleId)}
      </p>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-3">
        <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-[#737D78]">
          {role.description}
        </span>
        <span
          className="inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-[0.1em]"
          style={{ color: role.accent }}
        >
          Open gateway
          <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </span>
      </div>
    </Link>
  );
}

function transitionSummary(roleId: RoleId): string {
  switch (roleId) {
    case "command":
      return "Read regional loss intensity, Q1–Q4 gap shares, escalations and field outcomes.";
    case "analyst":
      return "Inspect calibrated patch calls, Grad-CAM evidence and issue a Q1–Q3 analyst verdict.";
    case "ranger":
      return "Open dispatched alerts on the tile viewport and record a ground-truth field verdict.";
    case "auditor":
      return "Audit confusion cells, calibration limits, class metrics and the reproducibility ledger.";
  }
}
