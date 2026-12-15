import type { ReactNode } from "react";
import StatusBadge from "@/components/portal/StatusBadge";

interface KpiCardProps {
  label: string;
  value: string;
  sublabel?: string;
  detail?: string;
  accent?: string;
  source?: "LIVE API" | "STATIC ARTIFACT" | "DEMO" | "UNAVAILABLE";
  icon?: ReactNode;
}

const SOURCE_TONE = {
  "LIVE API": "live",
  "STATIC ARTIFACT": "static",
  DEMO: "demo",
  UNAVAILABLE: "muted",
} as const;

export default function KpiCard({
  label,
  value,
  sublabel,
  detail,
  accent = "#00FF88",
  source = "LIVE API",
  icon,
}: KpiCardProps) {
  return (
    <article className="relative overflow-hidden border border-white/[0.09] bg-[#070C0A]/85 p-4">
      <span
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-px opacity-70"
        style={{
          background: `linear-gradient(90deg, transparent, ${accent}, transparent)`,
        }}
      />
      <div className="flex items-start justify-between gap-2">
        <p className="font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-[#8A938E]">
          {label}
        </p>
        {icon ?? <StatusBadge tone={SOURCE_TONE[source]}>{source}</StatusBadge>}
      </div>
      <p
        className="mt-2.5 font-mono text-[26px] font-bold leading-none tracking-tight text-[#F5F5F7]"
        style={{ color: accent }}
      >
        {value}
      </p>
      {sublabel && (
        <p className="mt-2 font-mono text-[10px] font-medium text-[#C9D1CC]">
          {sublabel}
        </p>
      )}
      {detail && (
        <p className="mt-1 font-mono text-[10px] leading-relaxed text-[#8A938E]">
          {detail}
        </p>
      )}
    </article>
  );
}
