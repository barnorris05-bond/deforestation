import type { ReactNode } from "react";
import { Inbox } from "lucide-react";

interface EmptyStateProps {
  title: string;
  message: string;
  action?: ReactNode;
}

export default function EmptyState({ title, message, action }: EmptyStateProps) {
  return (
    <div className="flex min-h-[150px] flex-col items-center justify-center gap-2 border border-dashed border-white/12 bg-[#0A1411]/50 p-6 text-center">
      <Inbox className="h-5 w-5 text-[#64748B]" aria-hidden="true" />
      <p className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[#E5E9E7]">
        {title}
      </p>
      <p className="max-w-md font-mono text-[10px] leading-relaxed text-[#64748B]">
        {message}
      </p>
      {action}
    </div>
  );
}
