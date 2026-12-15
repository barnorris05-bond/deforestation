import type { ReactNode } from "react";

interface SectionHeaderProps {
  kicker?: string;
  title: string;
  description?: string;
  action?: ReactNode;
  id?: string;
}

export default function SectionHeader({
  kicker,
  title,
  description,
  action,
  id,
}: SectionHeaderProps) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 border-b border-white/[0.07] pb-3">
      <div className="min-w-0">
        {kicker && (
          <p className="telemetry-kicker mb-1.5 text-[#00FF88]">{kicker}</p>
        )}
        <h2
          id={id}
          className="font-display text-lg font-bold uppercase tracking-[0.04em] text-[#F5F5F7] sm:text-xl"
        >
          {title}
        </h2>
        {description && (
          <p className="mt-1 max-w-3xl text-[11px] leading-relaxed text-[#8A938E]">
            {description}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
