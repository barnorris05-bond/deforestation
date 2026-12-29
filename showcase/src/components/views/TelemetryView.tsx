"use client";
import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { MetricCard } from "@/components/ui/MetricCard";
import { SlideOverDrawer } from "@/components/ui/SlideOverDrawer";
import { EmptyState } from "@/components/ui/EmptyState";
import { api } from "@/lib/apiClient";
import { keys } from "@/lib/queryKeys";
import { useTabQuerySync } from "@/hooks/useTabQuerySync";
import { BTN, BTN_PRIMARY, CARD, INPUT, StaleStamp, ViewError, ViewSkeleton } from "./viewState";

type Range = "24h" | "7d" | "30d" | "90d";
const RANGES: Range[] = ["24h", "7d", "30d", "90d"];

interface Telemetry {
  successRate: number | null;
  activeRuns: number;
  tier1Signals: number;
  openAlerts: number;
  budget: { used: number; limit: number };
  generatedAt: string;
}

interface Kpi {
  id: string;
  label: string;
  value: string;
  detail: string;
}

function Body() {
  const { get, setParams } = useTabQuerySync();
  const rangeParam = get("range");
  const range: Range = RANGES.includes(rangeParam as Range) ? (rangeParam as Range) : "7d";
  const [openId, setOpenId] = useState<string | null>(null);

  const query = useQuery({
    queryKey: keys.telemetry(range),
    queryFn: ({ signal }) => api<Telemetry>(`overview/telemetry?range=${range}`, { signal }),
    refetchInterval: 60_000,
  });
  const data = query.data?.data;

  const kpis: Kpi[] = data
    ? [
        {
          id: "success-rate",
          label: "Success rate",
          value: data.successRate === null ? "—" : `${(data.successRate * 100).toFixed(1)}%`,
          detail: "Succeeded / (succeeded + failed) runs in range.",
        },
        { id: "active-runs", label: "Active runs", value: String(data.activeRuns), detail: "Queued and running runs." },
        { id: "tier1-signals", label: "Tier 1 signals", value: String(data.tier1Signals), detail: "Undismissed Tier 1 signals in range." },
        {
          id: "spend",
          label: "Spend this month",
          value: `$${data.budget.used.toFixed(2)}`,
          detail: `Monthly limit $${data.budget.limit.toFixed(2)}.`,
        },
      ]
    : [];

  const isEmpty =
    data !== undefined &&
    data.successRate === null &&
    data.activeRuns === 0 &&
    data.tier1Signals === 0 &&
    data.openAlerts === 0 &&
    data.budget.used === 0;

  const kpi = kpis.find((item) => item.id === openId) ?? null;
  const ratio = data && data.budget.limit > 0 ? data.budget.used / data.budget.limit : 0;
  const overBudget = ratio > 1;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <label className="text-xs uppercase tracking-wide text-sw-muted" htmlFor="telemetry-range">
            Range
          </label>
          <select
            id="telemetry-range"
            className={INPUT}
            value={range}
            onChange={(event) => setParams({ range: event.target.value === "7d" ? null : event.target.value })}
          >
            {RANGES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
          <button type="button" className={BTN} onClick={() => void query.refetch()} disabled={query.isFetching}>
            <RefreshCw className={`h-3.5 w-3.5 ${query.isFetching ? "animate-spin motion-reduce:animate-none" : ""}`} aria-hidden />
            Refresh
          </button>
        </div>
        <StaleStamp updatedAt={query.dataUpdatedAt} intervalMs={60_000} />
      </div>

      {query.isPending ? (
        <ViewSkeleton cards={4} rows={4} />
      ) : query.isError ? (
        <ViewError error={query.error} onRetry={() => void query.refetch()} />
      ) : isEmpty ? (
        <EmptyState
          title="No telemetry yet"
          description="Run a skill to produce metrics."
          action={
            <Link href="/app/agents/catalog" className={BTN_PRIMARY}>
              Open Skill Catalog
            </Link>
          }
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {kpis.map((item) => (
              <MetricCard key={item.id} label={item.label} value={item.value} onClick={() => setOpenId(item.id)} />
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-12">
            <section className={`${CARD} lg:col-span-8`} aria-labelledby="budget-gauge-heading">
              <h2 id="budget-gauge-heading" className="text-sm font-medium">
                Monthly budget utilisation
              </h2>
              <p className="mt-1 text-xs text-sw-fg2">
                {data ? `$${data.budget.used.toFixed(2)} used of $${data.budget.limit.toFixed(2)} limit.` : ""}
              </p>
              <div
                className="mt-4 h-3 w-full overflow-hidden rounded-full border border-sw-line bg-sw-surface"
                role="meter"
                aria-valuemin={0}
                aria-valuemax={Math.max(1, data?.budget.limit ?? 1)}
                aria-valuenow={data?.budget.used ?? 0}
                aria-label="Monthly budget used"
              >
                <div
                  className={`h-full ${overBudget ? "bg-sw-alert" : "bg-sw-accent"}`}
                  style={{ width: `${Math.min(100, Math.max(0, ratio * 100))}%` }}
                />
              </div>
              <p className={`mt-2 font-mono text-xs ${overBudget ? "text-sw-alert" : "text-sw-muted"}`}>
                {overBudget ? "Over the monthly limit" : `${(ratio * 100).toFixed(1)}% used`}
              </p>
            </section>
            <section className={`${CARD} lg:col-span-4`} aria-labelledby="telemetry-context-heading">
              <h2 id="telemetry-context-heading" className="text-sm font-medium">
                At a glance
              </h2>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-sw-muted">Open alerts</dt>
                  <dd className="font-mono">{data?.openAlerts ?? 0}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-sw-muted">Generated at</dt>
                  <dd className="font-mono text-xs">{data ? new Date(data.generatedAt).toLocaleString() : "—"}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-sw-muted">Source</dt>
                  <dd className="font-mono text-xs">/api/overview/telemetry</dd>
                </div>
              </dl>
            </section>
          </div>
        </>
      )}

      <SlideOverDrawer open={kpi !== null} title={kpi?.label ?? ""} onClose={() => setOpenId(null)}>
        {kpi && (
          <dl className="grid grid-cols-[9rem_1fr] gap-3 text-sm">
            <dt className="text-sw-muted">Value</dt>
            <dd className="font-mono text-sw-fg">{kpi.value}</dd>
            <dt className="text-sw-muted">Definition</dt>
            <dd>{kpi.detail}</dd>
            <dt className="text-sw-muted">Range</dt>
            <dd className="font-mono">{range}</dd>
            <dt className="text-sw-muted">Generated at</dt>
            <dd className="font-mono text-xs">{data ? new Date(data.generatedAt).toUTCString() : "—"}</dd>
            <dt className="text-sw-muted">Source</dt>
            <dd className="break-all font-mono text-xs">GET /api/overview/telemetry?range={range}</dd>
          </dl>
        )}
      </SlideOverDrawer>
    </div>
  );
}

export function TelemetryView() {
  return (
    <Suspense fallback={<ViewSkeleton cards={4} rows={4} />}>
      <Body />
    </Suspense>
  );
}
