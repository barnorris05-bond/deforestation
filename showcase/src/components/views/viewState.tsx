"use client";
import React, { useEffect, useState } from "react";
import { AlertTriangle, Lock, RefreshCw } from "lucide-react";
import { ClientError } from "@/lib/apiClient";
import type { Permission } from "@/config/rbac";
import { EmptyState } from "@/components/ui/EmptyState";

export const CARD = "rounded-lg border border-sw-line bg-sw-panel p-4";
export const INPUT = "h-9 rounded-md border border-sw-line bg-transparent px-3 text-sm";
export const BTN = "inline-flex items-center gap-1.5 rounded-md border border-sw-line px-3 py-1.5 text-sm hover:border-sw-active disabled:opacity-40";
export const BTN_PRIMARY = "inline-flex items-center gap-1.5 rounded-md border border-sw-accent bg-sw-accent px-3 py-1.5 text-sm font-medium text-[var(--sw-ink-on-accent)] hover:opacity-90 disabled:opacity-40";
export const BTN_DANGER = "inline-flex items-center gap-1.5 rounded-md border border-sw-line px-3 py-1.5 text-sm text-sw-alert hover:border-sw-alert disabled:opacity-40";
export const TABLE_HEAD = "bg-sw-surface text-xs uppercase text-sw-muted";
export const TH = "px-3 py-2 text-left font-medium";
export const TD = "px-3 py-2";

export function CardsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="h-28 animate-pulse rounded-lg border border-sw-line bg-sw-surface" />
      ))}
    </div>
  );
}

export function RowsSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="space-y-2" aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-10 animate-pulse rounded bg-sw-surface" />
      ))}
    </div>
  );
}

export function ViewSkeleton({ cards = 4, rows = 6 }: { cards?: number; rows?: number }) {
  return (
    <div aria-busy="true" aria-label="Loading view" className="space-y-4">
      <CardsSkeleton count={cards} />
      <RowsSkeleton rows={rows} />
    </div>
  );
}

export function errorParts(error: unknown): { code: string; requestId?: string; message: string } {
  if (error instanceof ClientError) return { code: error.code, requestId: error.requestId, message: error.message };
  if (error instanceof Error) return { code: "NETWORK", message: error.message };
  return { code: "UNKNOWN", message: "Unexpected error" };
}

export function ViewError({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { code, requestId, message } = errorParts(error);
  return (
    <div role="alert" data-testid="view-error" className="rounded-lg border border-sw-alert p-5">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-sw-alert" aria-hidden />
        <div className="min-w-0">
          <h2 className="font-medium">This data could not be loaded</h2>
          <p className="mt-1 text-sm text-sw-fg2">{message}</p>
          <p className="mt-2 font-mono text-xs text-sw-muted">
            Code <span className="text-sw-fg">{code}</span>
            {requestId && <> · Request ID <span className="text-sw-fg">{requestId}</span></>}
          </p>
          {onRetry && (
            <button type="button" onClick={onRetry} className={`${BTN} mt-3`}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden /> Retry
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function StaleStamp({ updatedAt, intervalMs = 30_000 }: { updatedAt: number; intervalMs?: number }) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = window.setInterval(tick, 15_000);
    return () => window.clearInterval(id);
  }, []);
  if (!updatedAt) return null;
  const stale = now > 0 && now - updatedAt > intervalMs * 2;
  return (
    <span
      data-stale={stale ? "true" : "false"}
      title={stale ? "Data is older than 2× the refresh interval" : "Data age is within the refresh interval"}
      className={`font-mono text-xs ${stale ? "text-sw-amber" : "text-sw-muted"}`}
    >
      {stale ? "Stale · " : "Updated "}
      {new Date(updatedAt).toLocaleTimeString()}
    </span>
  );
}

export function ForbiddenState({ permission }: { permission: Permission }) {
  return <EmptyState icon={Lock} title="Access restricted" description={`Requires the ${permission} permission.`} />;
}

export function FilteredEmpty({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <EmptyState
      title={label}
      action={
        <button type="button" className={BTN} onClick={onClear}>
          Clear filters
        </button>
      }
    />
  );
}
