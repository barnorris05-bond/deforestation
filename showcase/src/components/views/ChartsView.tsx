"use client";
import React, { Suspense, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { api } from "@/lib/apiClient";
import { keys } from "@/lib/queryKeys";
import { useTabQuerySync } from "@/hooks/useTabQuerySync";
import { CARD, INPUT, RowsSkeleton, StaleStamp, ViewError } from "./viewState";

interface Analytics {
  tierSeries: { day: string; tier: number; count: number }[];
  funnel: { name: string; in: number; out: number }[];
}
const RANGES = [
  { id: "7d", days: 7 },
  { id: "30d", days: 30 },
  { id: "90d", days: 90 },
] as const;
const TIER_TONE: Record<number, string> = { 1: "bg-sw-accent", 2: "bg-sw-amber", 3: "bg-sw-muted" };

function Body() {
  const { get, setParams } = useTabQuerySync();
  const rangeParam = get("range");
  const range = RANGES.find((item) => item.id === rangeParam) ?? RANGES[1];
  const tierParam = get("tier");
  const tier = tierParam === "1" || tierParam === "2" || tierParam === "3" ? Number(tierParam) : null;
  const [funnelTable, setFunnelTable] = useState(false);
  const [tierTable, setTierTable] = useState(false);

  const query = useQuery({
    queryKey: keys.analytics(range.days),
    queryFn: ({ signal }) => api<Analytics>(`analytics?days=${range.days}`, { signal }),
    refetchInterval: 60_000,
  });
  const data = query.data?.data;

  const days = useMemo(() => {
    const map = new Map<string, Record<number, number>>();
    for (const point of data?.tierSeries ?? []) {
      const day = point.day.slice(0, 10);
      const entry = map.get(day) ?? {};
      entry[point.tier] = (entry[point.tier] ?? 0) + point.count;
      map.set(day, entry);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [data]);

  const tierPoints = useMemo(
    () =>
      days.map(([day, counts]) => {
        const visible = tier ? { [tier]: counts[tier] ?? 0 } : counts;
        const total = Object.values(visible).reduce((sum, count) => sum + count, 0);
        return { day, counts: visible, total };
      }),
    [days, tier],
  );
  const tierMax = Math.max(1, ...tierPoints.map((point) => point.total));
  const funnel = data?.funnel ?? [];
  const funnelMax = Math.max(1, ...funnel.map((stage) => stage.in));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs uppercase tracking-wide text-sw-muted" htmlFor="charts-range">
            Range
          </label>
          <select
            id="charts-range"
            className={INPUT}
            value={range.id}
            onChange={(event) => setParams({ range: event.target.value === "30d" ? null : event.target.value })}
          >
            {RANGES.map((item) => (
              <option key={item.id} value={item.id}>
                {item.id}
              </option>
            ))}
          </select>
          <label className="text-xs uppercase tracking-wide text-sw-muted" htmlFor="charts-tier">
            Segment
          </label>
          <select
            id="charts-tier"
            className={INPUT}
            value={tier === null ? "all" : String(tier)}
            onChange={(event) => setParams({ tier: event.target.value === "all" ? null : event.target.value })}
          >
            <option value="all">All tiers</option>
            <option value="1">Tier 1</option>
            <option value="2">Tier 2</option>
            <option value="3">Tier 3</option>
          </select>
        </div>
        <StaleStamp updatedAt={query.dataUpdatedAt} intervalMs={60_000} />
      </div>

      {query.isPending ? (
        <div aria-busy="true" aria-label="Loading charts" className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-6"><RowsSkeleton rows={7} /></div>
          <div className="lg:col-span-6"><RowsSkeleton rows={7} /></div>
          <div className="lg:col-span-12"><RowsSkeleton rows={6} /></div>
        </div>
      ) : query.isError ? (
        <ViewError error={query.error} onRetry={() => void query.refetch()} />
      ) : funnel.length === 0 && days.length === 0 ? (
        <EmptyState title="Not enough data to chart." description="Signals and run stages in the selected range feed these charts." />
      ) : (
        <div className="grid gap-4 lg:grid-cols-12">
          <section className={`${CARD} lg:col-span-6`} aria-labelledby="funnel-chart-heading">
            <div className="flex items-center justify-between gap-2">
              <h2 id="funnel-chart-heading" className="text-sm font-medium">
                Funnel chart
              </h2>
              <button type="button" className="rounded-md border border-sw-line px-2 py-1 text-xs" aria-pressed={funnelTable} onClick={() => setFunnelTable((value) => !value)}>
                {funnelTable ? "Show chart" : "Show table"}
              </button>
            </div>
            <ErrorBoundary resetKey={`funnel-${range.id}`}>
              {funnel.length === 0 ? (
                <p className="mt-3 text-sm text-sw-fg2">No run stages in this range.</p>
              ) : funnelTable ? (
                <table className="mt-3 w-full text-sm">
                  <caption className="sr-only">Funnel chart data</caption>
                  <thead className="bg-sw-surface text-xs uppercase text-sw-muted">
                    <tr>
                      <th scope="col" className="px-2 py-2 text-left">Stage</th>
                      <th scope="col" className="px-2 py-2 text-right">In</th>
                      <th scope="col" className="px-2 py-2 text-right">Out</th>
                    </tr>
                  </thead>
                  <tbody>
                    {funnel.map((stage) => (
                      <tr key={stage.name} className="border-t border-sw-line">
                        <td className="px-2 py-2 font-mono text-xs">{stage.name}</td>
                        <td className="px-2 py-2 text-right font-mono">{stage.in}</td>
                        <td className="px-2 py-2 text-right font-mono">{stage.out}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <ul className="mt-3 space-y-3">
                  {funnel.map((stage) => {
                    const width = Math.max(2, Math.min(100, (stage.in / funnelMax) * 100));
                    const outWidth = stage.in > 0 ? Math.max(2, Math.min(100, (stage.out / funnelMax) * 100)) : 2;
                    return (
                      <li key={stage.name}>
                        <div className="flex justify-between gap-2 font-mono text-xs">
                          <span>{stage.name}</span>
                          <span className="text-sw-muted">
                            {stage.in} → {stage.out}
                          </span>
                        </div>
                        <div className="mt-1 space-y-1" aria-hidden>
                          <div className="h-2 rounded-full bg-sw-surface" style={{ width: `${width}%` }} />
                          <div className="h-2 rounded-full bg-sw-accent" style={{ width: `${outWidth}%` }} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </ErrorBoundary>
          </section>

          <section className={`${CARD} lg:col-span-6`} aria-labelledby="tier-chart-heading">
            <div className="flex items-center justify-between gap-2">
              <h2 id="tier-chart-heading" className="text-sm font-medium">
                Tier trend chart
              </h2>
              <button type="button" className="rounded-md border border-sw-line px-2 py-1 text-xs" aria-pressed={tierTable} onClick={() => setTierTable((value) => !value)}>
                {tierTable ? "Show chart" : "Show table"}
              </button>
            </div>
            <ErrorBoundary resetKey={`tier-${range.id}-${tier ?? "all"}`}>
              {tierPoints.length === 0 || tierPoints.every((point) => point.total === 0) ? (
                <p className="mt-3 text-sm text-sw-fg2">No tiered signals in this range for the selected segment.</p>
              ) : tierTable ? (
                <table className="mt-3 w-full text-sm">
                  <caption className="sr-only">Tier trend chart data</caption>
                  <thead className="bg-sw-surface text-xs uppercase text-sw-muted">
                    <tr>
                      <th scope="col" className="px-2 py-2 text-left">Day</th>
                      {[1, 2, 3].filter((value) => tier === null || tier === value).map((value) => (
                        <th key={value} scope="col" className="px-2 py-2 text-right">T{value}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {tierPoints.map((point) => (
                      <tr key={point.day} className="border-t border-sw-line">
                        <td className="px-2 py-2 font-mono text-xs">{point.day}</td>
                        {[1, 2, 3].filter((value) => tier === null || tier === value).map((value) => (
                          <td key={value} className="px-2 py-2 text-right font-mono">{point.counts[value] ?? 0}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="mt-4">
                  <div className="flex h-44 items-end gap-1" role="img" aria-label="Stacked bars of signal tier counts per day">
                    {tierPoints.map((point) => (
                      <div key={point.day} className="flex min-w-0 flex-1 flex-col justify-end" title={`${point.day}: ${point.total} signals`}>
                        {[3, 2, 1]
                          .filter((value) => tier === null || tier === value)
                          .map((value) => {
                            const count = point.counts[value] ?? 0;
                            if (count === 0) return null;
                            return (
                              <div
                                key={value}
                                className={`${TIER_TONE[value]} w-full`}
                                style={{ height: `${Math.max(2, (count / tierMax) * 150)}px` }}
                              />
                            );
                          })}
                      </div>
                    ))}
                  </div>
                  <div className="mt-2 flex justify-between font-mono text-[10px] text-sw-muted">
                    <span>{tierPoints[0]?.day}</span>
                    <span>{tierPoints[tierPoints.length - 1]?.day}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-3 text-xs text-sw-muted">
                    {[1, 2, 3].filter((value) => tier === null || tier === value).map((value) => (
                      <span key={value} className="inline-flex items-center gap-1">
                        <span className={`inline-block h-2 w-2 rounded-sm ${TIER_TONE[value]}`} aria-hidden /> Tier {value}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </ErrorBoundary>
          </section>

          <section className={`${CARD} lg:col-span-12`} aria-labelledby="charts-data-heading">
            <h2 id="charts-data-heading" className="text-sm font-medium">
              Chart data table
            </h2>
            <p className="mt-1 text-xs text-sw-fg2">Raw values behind both charts for the selected range and segment.</p>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">Chart data table</caption>
                <thead className="bg-sw-surface text-xs uppercase text-sw-muted">
                  <tr>
                    <th scope="col" className="px-3 py-2 text-left">Source</th>
                    <th scope="col" className="px-3 py-2 text-left">Bucket</th>
                    <th scope="col" className="px-3 py-2 text-right">In</th>
                    <th scope="col" className="px-3 py-2 text-right">Out</th>
                  </tr>
                </thead>
                <tbody>
                  {funnel.map((stage) => (
                    <tr key={`funnel-${stage.name}`} className="border-t border-sw-line">
                      <td className="px-3 py-2 text-sw-muted">Funnel</td>
                      <td className="px-3 py-2 font-mono text-xs">{stage.name}</td>
                      <td className="px-3 py-2 text-right font-mono">{stage.in}</td>
                      <td className="px-3 py-2 text-right font-mono">{stage.out}</td>
                    </tr>
                  ))}
                  {tierPoints.flatMap((point) =>
                    [1, 2, 3]
                      .filter((value) => tier === null || tier === value)
                      .map((value) => (
                        <tr key={`tier-${point.day}-${value}`} className="border-t border-sw-line">
                          <td className="px-3 py-2 text-sw-muted">Tiers</td>
                          <td className="px-3 py-2 font-mono text-xs">
                            {point.day} · Tier {value}
                          </td>
                          <td className="px-3 py-2 text-right font-mono">{point.counts[value] ?? 0}</td>
                          <td className="px-3 py-2 text-right font-mono">—</td>
                        </tr>
                      )),
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export function ChartsView() {
  return (
    <Suspense
      fallback={
        <div aria-busy="true" aria-label="Loading charts" className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-6"><RowsSkeleton rows={7} /></div>
          <div className="lg:col-span-6"><RowsSkeleton rows={7} /></div>
          <div className="lg:col-span-12"><RowsSkeleton rows={6} /></div>
        </div>
      }
    >
      <Body />
    </Suspense>
  );
}
