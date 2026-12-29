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
        className="flex flex-wrap items-center justify-between gap-2 border border-[#D46A4C]/35 bg-[#D46A4C]/[0.06] px-3 py-2 font-mono text-[10px] text-[#EBB8A8]"
      >
        <span className="flex items-center gap-2">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#D46A4C]" />
          {message}
        </span>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 border border-[#D46A4C]/40 px-2 py-1 text-[9px] font-bold uppercase tracking-[0.12em] text-[#E6EAE8] transition-colors hover:bg-[#D46A4C]/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7DA88B]"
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
      className="flex min-h-[180px] flex-col items-center justify-center gap-3 border border-[#D46A4C]/30 bg-[#D46A4C]/[0.04] p-6 text-center"
    >
      <AlertTriangle className="h-6 w-6 text-[#D46A4C]" aria-hidden="true" />
      <div>
        <p className="font-mono text-xs font-bold uppercase tracking-[0.12em] text-[#E6EAE8]">
          {title}
        </p>
        <p className="mx-auto mt-1.5 max-w-lg font-mono text-[11px] leading-relaxed text-[#9AA6A1]">
          {message}
        </p>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-2 border border-[#D46A4C]/45 bg-[#D46A4C]/10 px-3.5 py-2 font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[#E6EAE8] transition-colors hover:bg-[#D46A4C]/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7DA88B]"
        >
          <RotateCw className="h-3.5 w-3.5" />
          Retry request
        </button>
      )}
    </div>
  );
}
