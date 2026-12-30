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
  live: "border-[#2D5A43]/35 bg-[#2D5A43]/[0.08] text-[#4A5751]",
  static: "border-[#2D5A43]/35 bg-[#2D5A43]/[0.08] text-[#4A5751]",
  demo: "border-[#A87424]/35 bg-[#A87424]/[0.08] text-[#8A5B14]",
  ok: "border-[#2D5A43]/35 bg-[#2D5A43]/[0.08] text-[#4A5751]",
  warn: "border-[#A87424]/35 bg-[#A87424]/[0.08] text-[#8A5B14]",
  error: "border-[#B03A2E]/40 bg-[#B03A2E]/[0.09] text-[#B03A2E]",
  muted: "border-[rgba(28,38,33,0.15)] bg-white/[0.04] text-[#6F7D76]",
  crimson: "border-[#B03A2E]/40 bg-[#B03A2E]/[0.09] text-[#B03A2E]",
};

const DOT_CLASSES: Record<BadgeTone, string> = {
  live: "bg-[#2D5A43] shadow-[0_0_8px_rgba(45,90,67,0.75)]",
  static: "bg-[#2D5A43]",
  demo: "bg-[#A87424]",
  ok: "bg-[#2D5A43] shadow-[0_0_8px_rgba(45,90,67,0.75)]",
  warn: "bg-[#A87424]",
  error: "bg-[#B03A2E]",
  muted: "bg-[#6F7D76]",
  crimson: "bg-[#B03A2E]",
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
