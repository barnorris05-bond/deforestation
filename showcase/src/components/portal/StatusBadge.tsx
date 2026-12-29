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
  live: "border-[#7DA88B]/35 bg-[#7DA88B]/[0.08] text-[#A3C4AE]",
  static: "border-[#8FA3AD]/35 bg-[#8FA3AD]/[0.08] text-[#B4BFBA]",
  demo: "border-[#D4A359]/35 bg-[#D4A359]/[0.08] text-[#E0C08A]",
  ok: "border-[#7DA88B]/35 bg-[#7DA88B]/[0.08] text-[#A3C4AE]",
  warn: "border-[#D4A359]/35 bg-[#D4A359]/[0.08] text-[#E0C08A]",
  error: "border-[#D46A4C]/40 bg-[#D46A4C]/[0.09] text-[#E39A84]",
  muted: "border-white/12 bg-white/[0.04] text-[#6C7974]",
  crimson: "border-[#D46A4C]/40 bg-[#D46A4C]/[0.09] text-[#E39A84]",
};

const DOT_CLASSES: Record<BadgeTone, string> = {
  live: "bg-[#7DA88B] shadow-[0_0_8px_rgba(125,168,139,0.75)]",
  static: "bg-[#8FA3AD]",
  demo: "bg-[#D4A359]",
  ok: "bg-[#7DA88B] shadow-[0_0_8px_rgba(125,168,139,0.75)]",
  warn: "bg-[#D4A359]",
  error: "bg-[#D46A4C]",
  muted: "bg-[#6C7974]",
  crimson: "bg-[#D46A4C]",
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
