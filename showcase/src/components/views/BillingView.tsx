"use client";
import React, { Suspense, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { EmptyState } from "@/components/ui/EmptyState";
import { MetricCard } from "@/components/ui/MetricCard";
import { SlideOverDrawer } from "@/components/ui/SlideOverDrawer";
import { api } from "@/lib/apiClient";
import { keys } from "@/lib/queryKeys";
import {
  BTN, BTN_PRIMARY, CARD, CardsSkeleton, INPUT, RowsSkeleton, StaleStamp, ViewError, errorParts,
} from "./viewState";

interface BreakerDto {
  id: string;
  metric: string;
  threshold: string | number;
  tripped: boolean;
  trippedAt: string | null;
}
interface BillingData {
  limit: number;
  spend: number;
  bySkill: { skill: string; cost: number }[];
  breakers: BreakerDto[];
}
const BREAKER_METRICS = ["bounce_rate", "monthly_spend"] as const;

function Body() {
  const client = useQueryClient();
  const [editOpen, setEditOpen] = useState(false);
  const [limitInput, setLimitInput] = useState("");
  const [metric, setMetric] = useState<string>("bounce_rate");
  const [thresholdInput, setThresholdInput] = useState("0.03");
  const [thresholds, setThresholds] = useState<Record<string, string>>({});
  const [actionError, setActionError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: keys.billing,
    queryFn: ({ signal }) => api<BillingData>("billing", { signal }),
    refetchInterval: 60_000,
  });
  const data = query.data?.data;

  const invalidate = () => void client.invalidateQueries({ queryKey: keys.billing });
  const setLimit = useMutation({
    mutationFn: (spendLimitUsd: number) => api<null>("billing", { method: "PATCH", json: { spendLimitUsd } }),
    onSuccess: () => {
      setEditOpen(false);
      invalidate();
      void client.invalidateQueries({ queryKey: ["overview"] });
    },
  });
  const setBreaker = useMutation({
    mutationFn: (body: { metric: string; threshold: number; reset: boolean }) =>
      api<null>("billing", { method: "PATCH", json: { breaker: body } }),
    onSuccess: () => {
      setActionError(null);
      invalidate();
    },
    onError: (error) => {
      const parts = errorParts(error);
      setActionError(`${parts.message} · Code ${parts.code}${parts.requestId ? ` · Request ID ${parts.requestId}` : ""}`);
    },
  });

  const openEdit = () => {
    setLimit.reset();
    setBreaker.reset();
    setActionError(null);
    setLimitInput(String(data?.limit ?? ""));
    setMetric("bounce_rate");
    setThresholdInput("0.03");
    setEditOpen(true);
  };

  if (query.isPending) {
    return (
      <div aria-busy="true" aria-label="Loading billing" className="space-y-4">
        <CardsSkeleton count={3} />
        <RowsSkeleton rows={6} />
      </div>
    );
  }
  if (query.isError) return <ViewError error={query.error} onRetry={() => void query.refetch()} />;

  const billing = data ?? { limit: 0, spend: 0, bySkill: [], breakers: [] };
  const remaining = billing.limit - billing.spend;
  const emptyUsage = billing.spend === 0 && billing.bySkill.length === 0;
  const limitParts = setLimit.error ? errorParts(setLimit.error) : null;
  const breakerParts = setBreaker.error ? errorParts(setBreaker.error) : null;

  const submitEdit = (event: React.FormEvent) => {
    event.preventDefault();
    setActionError(null);
    const limitValue = Number(limitInput);
    const thresholdValue = Number(thresholdInput);
    if (!Number.isFinite(limitValue) || limitValue <= 0 || limitValue > 1_000_000) {
      setActionError("Spend limit must be greater than 0 and at most 1,000,000.");
      return;
    }
    if (!Number.isFinite(thresholdValue) || thresholdValue < 0) {
      setActionError("Breaker threshold must be zero or greater.");
      return;
    }
    setLimit.mutate(limitValue);
    setBreaker.mutate({ metric, threshold: thresholdValue, reset: false });
  };

  const breakersSection = (
    <section className={CARD} aria-labelledby="breakers-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="breakers-heading" className="text-sm font-medium">
          Circuit breakers
        </h2>
        <button type="button" className={BTN} onClick={openEdit}>
          Set limit or breaker
        </button>
      </div>
      {actionError && (
        <p role="alert" className="mt-2 font-mono text-xs text-sw-alert">
          {actionError}
        </p>
      )}
      {billing.breakers.length === 0 ? (
        <p className="mt-2 text-sm text-sw-fg2">No breakers configured. Add one to stop runs when a metric crosses its threshold.</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {billing.breakers.map((breaker) => {
            const current = thresholds[breaker.id] ?? String(Number(breaker.threshold));
            return (
              <li key={breaker.id} className="flex flex-wrap items-end justify-between gap-3 rounded-md border border-sw-line p-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm">{breaker.metric}</span>
                    <span className={`font-mono text-xs ${breaker.tripped ? "text-sw-alert" : "text-sw-accent"}`}>
                      {breaker.tripped ? "tripped" : "armed"}
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-xs text-sw-muted">
                    Threshold {Number(breaker.threshold)}
                    {breaker.trippedAt ? ` · tripped ${new Date(breaker.trippedAt).toLocaleString()}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  <label className="text-xs text-sw-muted">
                    Threshold
                    <input
                      className={`${INPUT} mt-1 block h-8 w-28`}
                      type="number"
                      min="0"
                      step="any"
                      value={current}
                      onChange={(event) => setThresholds((values) => ({ ...values, [breaker.id]: event.target.value }))}
                    />
                  </label>
                  <button
                    type="button"
                    className={BTN}
                    disabled={setBreaker.isPending}
                    onClick={() => {
                      const value = Number(current);
                      if (!Number.isFinite(value) || value < 0) {
                        setActionError("Breaker threshold must be zero or greater.");
                        return;
                      }
                      setBreaker.mutate({ metric: breaker.metric, threshold: value, reset: false });
                    }}
                  >
                    Save threshold
                  </button>
                  {breaker.tripped && (
                    <button
                      type="button"
                      className={BTN_PRIMARY}
                      disabled={setBreaker.isPending}
                      onClick={() => setBreaker.mutate({ metric: breaker.metric, threshold: Number(breaker.threshold), reset: true })}
                    >
                      Reset breaker
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-sw-fg2">Spend is summed from run cost in the current UTC month. Breakers stay enforced by the server even if this page cannot load.</p>
        <StaleStamp updatedAt={query.dataUpdatedAt} intervalMs={60_000} />
      </div>

      {emptyUsage ? (
        <>
          <EmptyState
            title="No usage this period."
            description="No runs have recorded cost since the start of the month."
            action={
              <button type="button" className={BTN_PRIMARY} onClick={openEdit}>
                Set limit
              </button>
            }
          />
          {breakersSection}
        </>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <MetricCard label="Spend this month" value={`$${billing.spend.toFixed(2)}`} />
            <MetricCard label="Monthly limit" value={`$${billing.limit.toFixed(2)}`} />
            <MetricCard label="Remaining" value={`$${remaining.toFixed(2)}`} goodWhen="up" />
          </div>

          <section className={CARD} aria-labelledby="provider-spend-heading">
            <h2 id="provider-spend-heading" className="text-sm font-medium">
              Spend by skill
            </h2>
            {billing.bySkill.length === 0 ? (
              <p className="mt-2 text-sm text-sw-fg2">No skill recorded cost this period.</p>
            ) : (
              <div className="mt-3 overflow-x-auto rounded-lg border border-sw-line">
                <table className="w-full text-sm">
                  <caption className="sr-only">Spend by skill</caption>
                  <thead className="bg-sw-surface text-xs uppercase text-sw-muted">
                    <tr>
                      <th scope="col" className="px-3 py-2 text-left">Skill</th>
                      <th scope="col" className="px-3 py-2 text-right">Cost (USD)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...billing.bySkill]
                      .sort((a, b) => b.cost - a.cost)
                      .map((row) => (
                        <tr key={row.skill} className="border-t border-sw-line">
                          <td className="px-3 py-2 font-mono text-xs">{row.skill}</td>
                          <td className="px-3 py-2 text-right font-mono">${row.cost.toFixed(4)}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {breakersSection}
        </>
      )}

      <SlideOverDrawer open={editOpen} title="Limits and breakers" onClose={() => setEditOpen(false)}>
        <form className="space-y-4" onSubmit={submitEdit}>
          <label className="block text-sm">
            Monthly spend limit (USD)
            <input
              className={`${INPUT} mt-1 w-full`}
              type="number"
              min="0.01"
              max="1000000"
              step="any"
              value={limitInput}
              onChange={(event) => setLimitInput(event.target.value)}
              required
            />
          </label>
          <fieldset className="space-y-3 border-t border-sw-line pt-4">
            <legend className="text-sm font-medium">Configure a breaker</legend>
            <label className="block text-sm">
              Metric
              <select className={`${INPUT} mt-1 w-full`} value={metric} onChange={(event) => setMetric(event.target.value)}>
                {BREAKER_METRICS.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              Threshold
              <input
                className={`${INPUT} mt-1 w-full`}
                type="number"
                min="0"
                step="any"
                value={thresholdInput}
                onChange={(event) => setThresholdInput(event.target.value)}
                required
              />
            </label>
            <p className="text-xs text-sw-fg2">
              Saving writes the spend limit and upserts the breaker threshold without changing its tripped state. Use Reset on a tripped breaker to re-arm it.
            </p>
          </fieldset>
          {(limitParts || breakerParts) && (
            <div role="alert" className="rounded-md border border-sw-alert p-3 font-mono text-xs">
              <p className="text-sw-alert">{(limitParts ?? breakerParts)?.message}</p>
              <p className="mt-1 text-sw-muted">
                Code {(limitParts ?? breakerParts)?.code}
                {(limitParts ?? breakerParts)?.requestId ? ` · Request ID ${(limitParts ?? breakerParts)?.requestId}` : ""}
              </p>
            </div>
          )}
          {actionError && !limitParts && !breakerParts && (
            <p role="alert" className="font-mono text-xs text-sw-alert">
              {actionError}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={BTN_PRIMARY} disabled={setLimit.isPending || setBreaker.isPending}>
              {setLimit.isPending || setBreaker.isPending ? "Saving…" : "Save"}
            </button>
            <button type="button" className={BTN} onClick={() => setEditOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      </SlideOverDrawer>
    </div>
  );
}

export function BillingView() {
  return (
    <Suspense
      fallback={
        <div aria-busy="true" aria-label="Loading billing" className="space-y-4">
          <CardsSkeleton count={3} />
          <RowsSkeleton rows={6} />
        </div>
      }
    >
      <Body />
    </Suspense>
  );
}
