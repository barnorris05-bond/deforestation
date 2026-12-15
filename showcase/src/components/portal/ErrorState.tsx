import { AlertTriangle, RotateCw } from "lucide-react";

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  compact?: boolean;
}

export default function ErrorState({
  title = "Data request failed",
  message,
  onRetry,
  compact = false,
}: ErrorStateProps) {
  if (compact) {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-2 border border-[#FF2A3C]/35 bg-[#FF2A3C]/[0.06] px-3 py-2 font-mono text-[10px] text-[#FFB3BA]"
      >
        <span className="flex items-center gap-2">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#FF2A3C]" />
          {message}
        </span>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 border border-[#FF2A3C]/40 px-2 py-1 text-[9px] font-bold uppercase tracking-[0.12em] text-[#F5F5F7] transition-colors hover:bg-[#FF2A3C]/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00FF88]"
          >
            <RotateCw className="h-3 w-3" />
            Retry
          </button>
        )}
      </div>
    );
  }
  return (
    <div
      role="alert"
      className="flex min-h-[180px] flex-col items-center justify-center gap-3 border border-[#FF2A3C]/30 bg-[#FF2A3C]/[0.04] p-6 text-center"
    >
      <AlertTriangle className="h-6 w-6 text-[#FF2A3C]" aria-hidden="true" />
      <div>
        <p className="font-mono text-xs font-bold uppercase tracking-[0.12em] text-[#F5F5F7]">
          {title}
        </p>
        <p className="mx-auto mt-1.5 max-w-lg font-mono text-[11px] leading-relaxed text-[#B8B2B4]">
          {message}
        </p>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-2 border border-[#FF2A3C]/45 bg-[#FF2A3C]/10 px-3.5 py-2 font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[#F5F5F7] transition-colors hover:bg-[#FF2A3C]/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00FF88]"
        >
          <RotateCw className="h-3.5 w-3.5" />
          Retry request
        </button>
      )}
    </div>
  );
}
