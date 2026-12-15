interface LoadingStateProps {
  message?: string;
  compact?: boolean;
}

export default function LoadingState({
  message = "Loading telemetry...",
  compact = false,
}: LoadingStateProps) {
  if (compact) {
    return (
      <div
        role="status"
        className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-[#64748B]"
      >
        <span
          aria-hidden="true"
          className="inline-block h-3 w-3 animate-spin rounded-full border border-[#10B981]/25 border-t-[#10B981] motion-reduce:animate-none"
        />
        <span>{message}</span>
      </div>
    );
  }
  return (
    <div
      role="status"
      className="flex min-h-[180px] flex-col items-center justify-center gap-3 border border-white/[0.08] bg-[#0A1411]/70 p-6 text-center"
    >
      <span
        aria-hidden="true"
        className="inline-block h-7 w-7 animate-spin rounded-full border-2 border-[#10B981]/20 border-t-[#10B981] motion-reduce:animate-none"
      />
      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#64748B]">
        {message}
      </p>
    </div>
  );
}
