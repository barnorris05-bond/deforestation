import React from "react";
import { Inbox, type LucideIcon } from "lucide-react";

export function EmptyState({ title, description, icon: Icon = Inbox, action }: {
  title: string;
  description?: string;
  icon?: LucideIcon;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-sw-line px-6 py-12 text-center">
      <Icon className="h-8 w-8 text-sw-muted" aria-hidden />
      <h2 className="text-base font-medium">{title}</h2>
      {description && <p className="max-w-md text-sm text-sw-fg2">{description}</p>}
      {action}
    </div>
  );
}
