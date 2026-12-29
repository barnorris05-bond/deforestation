"use client";
import React, { Suspense, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { MetricCard } from "@/components/ui/MetricCard";
import { SlideOverDrawer } from "@/components/ui/SlideOverDrawer";
import { api } from "@/lib/apiClient";
import { keys } from "@/lib/queryKeys";
import { useRoleGate } from "@/hooks/useRoleGate";
import { useTabQuerySync } from "@/hooks/useTabQuerySync";
import {
  BTN, CARD, INPUT, RowsSkeleton, StaleStamp, ViewError, errorParts,
} from "./viewState";

interface RunDto {
  id: string;
  skillSlug: string;
  status: string;
  stages: unknown;
  createdAt: string;
}
interface Stage { name: string; in: number | null; out: number | null; costUsd: number | null }
interface BreakerDto { id: string; metric: string; threshold: string | number; tripped: boolean; trippedAt: string | null }
interface BillingData { limit: number; spend: number; breakers: BreakerDto[] }

function toNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function parseStages(raw: unknown): Stage[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry, index) => {
    if (typeof entry !== "object" || entry === null) return [];
    const record = entry as Record<string, unknown>;
    const name = typeof record.name === "string" && record.name ? record.name : `Stage ${index + 1}`;
    return [
      {
        name,
        in: toNumber(record.in ?? record.input),
        out: toNumber(record.out ?? record.output),
        costUsd: toNumber(record.costUsd ?? record.cost),
      },
    ];
  });
}

function fmt(value: number | null, digits = 0): string {
  if (value === null) return "—";
  return digits > 0 ? value.toFixed(digits) : String(Math.round(value));
}

function Body() {
  const { get, setParams } = useTabQuerySync();
  const { can } = useRoleGate();
  const canBilling = can("billing:manage");
  const client = useQueryClient();
  const runParam = get("run");
  const stageParam = get("item");
  const [billingError, setBillingError] = useState<string | null>(null);

  const runsQuery = useQuery({
    queryKey: ["agents", "runs", "recent"],
    queryFn: ({ signal }) => api<RunDto[]>("runs?limit=50", { signal }),
  });
  const runs = runsQuery.data?.data ?? [];
  const runId = runParam && runs.some((run) => run.id === runParam) ? runParam : runs[0]?.id ?? null;

  const detailQuery = useQuery({
    queryKey: keys.run(runId ?? "none"),
    queryFn: ({ signal }) => api<RunDto>(`runs/${runId}`, { signal }),
    enabled: runId !== null,
  });
  const run = detailQuery.data?.data ?? null;
  const stages = useMemo(() => parseStages(run?.stages), [run]);
  const maxFlow = useMemo(() => Math.max(1, ...stages.map((stage) => Math.max(stage.in ?? 0, stage.out ?? 0))), [stages]);

  const billingQuery = useQuery({
    queryKey: keys.billing,
    queryFn: ({ signal }) => api<BillingData>("billing", { signal }),
    enabled: canBilling,
  });
  const resetBreaker = useMutation({
    mutationFn: (breaker: BreakerDto) =>
      api<null>("billing", {
        method: "PATCH",
        json: { breaker: { metric: breaker.metric, threshold: Number(breaker.threshold), reset: true } },
      }),
    onSuccess: () => void client.invalidateQueries({ queryKey: keys.billing }),
    onError: (error) => setBillingError(`${errorParts(error).message} (${errorParts(error).code})`),
  });

  const totalCost = stages.reduce((sum, stage) => sum + (stage.costUsd ?? 0), 0);
  const entry = [...stages].reverse().find((stage) => stage.in !== null)?.in ?? null;
  const exit = [...stages].reverse().find((stage) => stage.out !== null)?.out ?? null;
  const verification = stages.find((stage) => /verif/i.test(stage.name)) ?? null;
  const stageIndex = stageParam !== null && /^\d+$/.test(stageParam) ? Number(stageParam) : null;
  const stage = stageIndex !== null ? stages[stageIndex] ?? null : null;

  if (runsQuery.isPending) {
    return (
      <div aria-busy="true" aria-label="Loading waterfall" className="space-y-4">
        <RowsSkeleton rows={4} />
        <RowsSkeleton rows={8} />
      </div>
    );
  }
  if (runsQuery.isError) return <ViewError error={runsQuery.error} onRetry={() => void runsQuery.refetch()} />;
  if (runs.length === 0) {
    return <EmptyState title="No enrichment has run." description="Queue a skill run to see its stage waterfall." />;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs uppercase tracking-wide text-sw-muted" htmlFor="waterfall-run">
            Run
          </label>
          <select
            id="waterfall-run"
            className={`${INPUT} max-w-md`}
            value={runId ?? ""}
            onChange={(event) => setParams({ run: event.target.value, item: null })}
          >
            {runs.map((entryRun) => (
              <option key={entryRun.id} value={entryRun.id}>
                {entryRun.skillSlug} · {entryRun.status} · {new Date(entryRun.createdAt).toLocaleString()}
              </option>
            ))}
          </select>
        </div>
        <StaleStamp updatedAt={detailQuery.dataUpdatedAt} intervalMs={15_000} />
      </div>

      {detailQuery.isPending ? (
        <div aria-busy="true" aria-label="Loading waterfall" className="space-y-4">
          <RowsSkeleton rows={4} />
          <RowsSkeleton rows={8} />
        </div>
      ) : detailQuery.isError ? (
        <ViewError error={detailQuery.error} onRetry={() => void detailQuery.refetch()} />
      ) : !run || stages.length === 0 ? (
        <EmptyState title="No enrichment has run." description="This run has no recorded stages yet." />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard label="Stages" value={String(stages.length)} />
            <MetricCard label="Entry" value={fmt(entry)} />
            <MetricCard label="Exit" value={fmt(exit)} />
            <MetricCard label="Stage cost" value={`$${totalCost.toFixed(4)}`} />
          </div>

          <div className="grid gap-4 lg:grid-cols-12">
            <section className={`${CARD} lg:col-span-8`} aria-labelledby="funnel-heading">
              <h2 id="funnel-heading" className="text-sm font-medium">
                Funnel stages
              </h2>
              <p className="mt-1 text-xs text-sw-fg2">Select a stage to open its drilldown.</p>
              <ol className="mt-3 space-y-3">
                {stages.map((item, index) => {
                  const flow = Math.max(item.in ?? 0, item.out ?? 0);
                  const width = Math.max(2, Math.min(100, (flow / maxFlow) * 100));
                  return (
                    <li key={`${item.name}-${index}`}>
                      <button
                        type="button"
                        onClick={() => setParams({ item: String(index) }, "push")}
                        className="w-full rounded-md border border-sw-line p-3 text-left hover:border-sw-active"
                      >
                        <span className="flex flex-wrap items-center justify-between gap-2 text-sm">
                          <span className="font-mono text-xs text-sw-fg">
                            {index + 1}. {item.name}
                          </span>
                          <span className="font-mono text-xs text-sw-muted">
                            in {fmt(item.in)} → out {fmt(item.out)} · ${(item.costUsd ?? 0).toFixed(4)}
                          </span>
                        </span>
                        <span className="mt-2 block h-2 w-full overflow-hidden rounded-full bg-sw-surface" aria-hidden>
                          <span className="block h-full bg-sw-accent" style={{ width: `${width}%` }} />
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </section>

            <div className="space-y-4 lg:col-span-4">
              <section className={CARD} aria-labelledby="verification-heading">
                <h2 id="verification-heading" className="text-sm font-medium">
                  Verification breakdown
                </h2>
                {verification ? (
                  <dl className="mt-3 space-y-2 text-sm">
                    <div className="flex justify-between gap-2">
                      <dt className="text-sw-muted">Stage</dt>
                      <dd className="font-mono text-xs">{verification.name}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-sw-muted">In</dt>
                      <dd className="font-mono">{fmt(verification.in)}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-sw-muted">Out</dt>
                      <dd className="font-mono">{fmt(verification.out)}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-sw-muted">Pass rate</dt>
                      <dd className="font-mono">
                        {verification.in && verification.out !== null
                          ? `${((verification.out / verification.in) * 100).toFixed(1)}%`
                          : "—"}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-sw-muted">Cost</dt>
                      <dd className="font-mono">${(verification.costUsd ?? 0).toFixed(4)}</dd>
                    </div>
                  </dl>
                ) : (
                  <p className="mt-2 text-sm text-sw-fg2">No verification stage recorded in this run.</p>
                )}
              </section>

              <section className={CARD} aria-labelledby="breaker-heading">
                <h2 id="breaker-heading" className="text-sm font-medium">
                  Circuit breakers
                </h2>
                {!canBilling ? (
                  <p className="mt-2 flex items-start gap-2 text-sm text-sw-muted">
                    <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                    Requires the billing:manage permission to read breaker status.
                  </p>
                ) : billingQuery.isPending ? (
                  <div className="mt-3">
                    <RowsSkeleton rows={3} />
                  </div>
                ) : billingQuery.isError ? (
                  <div className="mt-3">
                    <ViewError error={billingQuery.error} onRetry={() => void billingQuery.refetch()} />
                  </div>
                ) : (billingQuery.data?.data.breakers.length ?? 0) === 0 ? (
                  <p className="mt-2 text-sm text-sw-fg2">No breakers configured.</p>
                ) : (
                  <ul className="mt-3 space-y-3 text-sm">
                    {billingQuery.data?.data.breakers.map((breaker) => (
                      <li key={breaker.id} className="space-y-1 rounded-md border border-sw-line p-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs">{breaker.metric}</span>
                          <span className={`font-mono text-xs ${breaker.tripped ? "text-sw-alert" : "text-sw-accent"}`}>
                            {breaker.tripped ? "tripped" : "armed"}
                          </span>
                        </div>
                        <p className="font-mono text-xs text-sw-muted">Threshold {Number(breaker.threshold)}</p>
                        {breaker.tripped && (
                          <button
                            type="button"
                            className={BTN}
                            disabled={resetBreaker.isPending}
                            onClick={() => resetBreaker.mutate(breaker)}
                          >
                            {resetBreaker.isPending ? "Resetting…" : "Reset breaker"}
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                {billingError && (
                  <p role="alert" className="mt-2 font-mono text-xs text-sw-alert">
                    {billingError}
                  </p>
                )}
              </section>
            </div>
          </div>
        </>
      )}

      <SlideOverDrawer
        open={stage !== null}
        title={stage ? `Stage: ${stage.name}` : ""}
        onClose={() => setParams({ item: null })}
      >
        {stage && (
          <dl className="grid grid-cols-[8rem_1fr] gap-3 text-sm">
            <dt className="text-sw-muted">Name</dt>
            <dd className="font-mono text-xs">{stage.name}</dd>
            <dt className="text-sw-muted">In</dt>
            <dd className="font-mono">{fmt(stage.in)}</dd>
            <dt className="text-sw-muted">Out</dt>
            <dd className="font-mono">{fmt(stage.out)}</dd>
            <dt className="text-sw-muted">Pass rate</dt>
            <dd className="font-mono">
              {stage.in && stage.out !== null ? `${((stage.out / stage.in) * 100).toFixed(1)}%` : "—"}
            </dd>
            <dt className="text-sw-muted">Cost</dt>
            <dd className="font-mono">${(stage.costUsd ?? 0).toFixed(4)}</dd>
            <dt className="text-sw-muted">Run</dt>
            <dd className="break-all font-mono text-xs">{run?.id}</dd>
          </dl>
        )}
      </SlideOverDrawer>
    </div>
  );
}

export function WaterfallView() {
  return (
    <Suspense
      fallback={
        <div aria-busy="true" aria-label="Loading waterfall" className="space-y-4">
          <RowsSkeleton rows={4} />
          <RowsSkeleton rows={8} />
        </div>
      }
    >
      <Body />
    </Suspense>
  );
}
