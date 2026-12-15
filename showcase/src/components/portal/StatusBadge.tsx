import type { ReactNode } from "react";

type BadgeTone =
  | "live"
  | "static"
  | "demo"
  | "ok"
  | "warn"
  | "error"
  | "muted"
  | "crimson";

interface StatusBadgeProps {
  tone?: BadgeTone;
  children: ReactNode;
  dot?: boolean;
  className?: string;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  live: "border-[#10B981]/35 bg-[#10B981]/[0.08] text-[#6EE7B7]",
  static: "border-[#38BDF8]/35 bg-[#38BDF8]/[0.08] text-[#7DD3FC]",
  demo: "border-[#F59E0B]/35 bg-[#F59E0B]/[0.08] text-[#FCD34D]",
  ok: "border-[#10B981]/35 bg-[#10B981]/[0.08] text-[#6EE7B7]",
  warn: "border-[#F59E0B]/35 bg-[#F59E0B]/[0.08] text-[#FCD34D]",
  error: "border-[#F43F5E]/40 bg-[#F43F5E]/[0.09] text-[#FDA4AF]",
  muted: "border-white/12 bg-white/[0.04] text-[#64748B]",
  crimson: "border-[#F43F5E]/40 bg-[#F43F5E]/[0.09] text-[#FDA4AF]",
};

const DOT_CLASSES: Record<BadgeTone, string> = {
  live: "bg-[#10B981] shadow-[0_0_8px_rgba(16,185,129,0.75)]",
  static: "bg-[#38BDF8]",
  demo: "bg-[#F59E0B]",
  ok: "bg-[#10B981] shadow-[0_0_8px_rgba(16,185,129,0.75)]",
  warn: "bg-[#F59E0B]",
  error: "bg-[#F43F5E]",
  muted: "bg-[#64748B]",
  crimson: "bg-[#F43F5E]",
};

export default function StatusBadge({
  tone = "muted",
  children,
  dot = false,
  className = "",
}: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap border px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-[0.13em] ${TONE_CLASSES[tone]} ${className}`}
    >
      {dot && (
        <span
          aria-hidden="true"
          className={`inline-block h-1.5 w-1.5 rounded-full ${DOT_CLASSES[tone]}`}
        />
      )}
      {children}
    </span>
  );
}
