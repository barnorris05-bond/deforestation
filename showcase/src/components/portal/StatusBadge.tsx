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
  live: "border-[#00FF88]/35 bg-[#00FF88]/[0.08] text-[#7BFFC0]",
  static: "border-[#38BDF8]/35 bg-[#38BDF8]/[0.08] text-[#7DD3FC]",
  demo: "border-[#FFB020]/35 bg-[#FFB020]/[0.08] text-[#FFD37A]",
  ok: "border-[#00FF88]/35 bg-[#00FF88]/[0.08] text-[#7BFFC0]",
  warn: "border-[#FFB020]/35 bg-[#FFB020]/[0.08] text-[#FFD37A]",
  error: "border-[#FF2A3C]/40 bg-[#FF2A3C]/[0.09] text-[#FF8A95]",
  muted: "border-white/12 bg-white/[0.04] text-[#8A938E]",
  crimson: "border-[#FF1E56]/40 bg-[#FF1E56]/[0.09] text-[#FF9BB5]",
};

const DOT_CLASSES: Record<BadgeTone, string> = {
  live: "bg-[#00FF88] shadow-[0_0_8px_rgba(0,255,136,0.75)]",
  static: "bg-[#38BDF8]",
  demo: "bg-[#FFB020]",
  ok: "bg-[#00FF88] shadow-[0_0_8px_rgba(0,255,136,0.75)]",
  warn: "bg-[#FFB020]",
  error: "bg-[#FF2A3C]",
  muted: "bg-[#8A938E]",
  crimson: "bg-[#FF1E56]",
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
