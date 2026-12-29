"use client";
import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { SlideOverDrawer } from "@/components/ui/SlideOverDrawer";
import { api } from "@/lib/apiClient";
import { keys } from "@/lib/queryKeys";
import { useRoleGate } from "@/hooks/useRoleGate";
import { useTabQuerySync } from "@/hooks/useTabQuerySync";
import {
  BTN, BTN_DANGER, BTN_PRIMARY, CARD, FilteredEmpty, INPUT, RowsSkeleton, StaleStamp, ViewError, errorParts,
} from "./viewState";

interface SignalDto {
  id: string;
  account: string;
  type: string;
  tier: number;
  firstParty: boolean;
  signalDate: string;
  sourceUrl: string;
  icpReason: string;
  assigneeId: string | null;
  dismissedAt: string | null;
}

const TIERS = [
  { id: "all", label: "All tiers" },
  { id: "1", label: "T1" },
  { id: "2", label: "T2" },
  { id: "3", label: "T3" },
] as const;

function Body() {
  const { get, setParams } = useTabQuerySync();
  const { can } = useRoleGate();
  const canWrite = can("config:write");
  const client = useQueryClient();
  const tierParam = get("tier") ?? "all";
  const tier = tierParam === "1" || tierParam === "2" || tierParam === "3" ? tierParam : "all";
  const typeFilter = get("kind") ?? "all";
  const q = get("q") ?? "";
  const account = get("item");
  const [assignee, setAssignee] = useState("");

  const query = useInfiniteQuery({
    queryKey: keys.signals(tier, q),
    initialPageParam: "",
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({ limit: "50" });
      if (pageParam) params.set("cursor", pageParam);
      if (tier !== "all") params.set("tier", tier);
      if (q.trim()) params.set("q", q.trim());
      return api<SignalDto[]>(`signals?${params}`, { signal });
    },
    getNextPageParam: (last) => last.meta?.nextCursor ?? undefined,
  });
  const signals = useMemo(() => query.data?.pages.flatMap((page) => page.data) ?? [], [query.data]);

  const types = useMemo(() => {
    const set = new Set(signals.map((signal) => signal.type));
    if (typeFilter !== "all") set.add(typeFilter);
    return Array.from(set).sort();
  }, [signals, typeFilter]);

  const filtered = useMemo(
    () => (typeFilter === "all" ? signals : signals.filter((signal) => signal.type === typeFilter)),
    [signals, typeFilter],
  );

  const accounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const signal of signals) counts.set(signal.account, (counts.get(signal.account) ?? 0) + 1);
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [signals]);

  const dossier = useMemo(() => signals.filter((signal) => signal.account === account), [signals, account]);

  useEffect(() => {
    setAssignee("");
    patchSignal.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account]);

  const patchSignal = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Record<string, unknown> }) =>
      api<null>(`signals/${id}`, { method: "PATCH", json: body }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["signals"] });
      void client.invalidateQueries({ queryKey: ["overview"] });
    },
  });

  const hasFilters = tier !== "all" || typeFilter !== "all" || q.trim() !== "";
  const clearFilters = () => setParams({ tier: null, kind: null, q: null });
  const patchParts = patchSignal.error ? errorParts(patchSignal.error) : null;
  const staleMinutes = (iso: string) => Math.round((Date.now() - new Date(iso).getTime()) / 86_400_000);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Tier filter" className="flex overflow-hidden rounded-md border border-sw-line">
            {TIERS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={tier === item.id}
                onClick={() => setParams({ tier: item.id === "all" ? null : item.id })}
                className={`px-3 py-1.5 text-sm ${tier === item.id ? "bg-sw-surface text-sw-fg" : "text-sw-muted hover:text-sw-fg"}`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <input
            type="search"
            aria-label="Search account"
            placeholder="Search account"
            value={q}
            onChange={(event) => setParams({ q: event.target.value })}
            className={`${INPUT} w-52`}
          />
          <label className="sr-only" htmlFor="signal-type">
            Signal type
          </label>
          <select
            id="signal-type"
            className={INPUT}
            value={typeFilter}
            onChange={(event) => setParams({ kind: event.target.value === "all" ? null : event.target.value })}
          >
            <option value="all">All types</option>
            {types.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </div>
        <StaleStamp updatedAt={query.dataUpdatedAt} intervalMs={30_000} />
      </div>

      {query.isPending ? (
        <div aria-busy="true" aria-label="Loading signals" className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-3"><RowsSkeleton rows={8} /></div>
          <div className="lg:col-span-9"><RowsSkeleton rows={8} /></div>
        </div>
      ) : query.isError ? (
        <ViewError error={query.error} onRetry={() => void query.refetch()} />
      ) : signals.length === 0 && !hasFilters ? (
        <EmptyState
          title="No signals in range."
          description="Connect a source or ingest a signal to populate the timeline."
          action={
            can("integration:manage") ? (
              <Link href="/app/settings/integrations" className={BTN_PRIMARY}>
                Configure sources
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-12">
          <aside className={`${CARD} lg:col-span-3`} aria-labelledby="account-list-heading">
            <h2 id="account-list-heading" className="text-sm font-medium">
              Accounts
            </h2>
            <p className="mt-1 text-xs text-sw-fg2">{accounts.length} accounts in the loaded signals.</p>
            {accounts.length === 0 ? (
              <p className="mt-3 text-sm text-sw-muted">No accounts loaded.</p>
            ) : (
              <ul className="mt-3 max-h-[32rem] space-y-1 overflow-y-auto">
                {accounts.map(([name, count]) => (
                  <li key={name}>
                    <button
                      type="button"
                      aria-current={account === name ? "true" : undefined}
                      onClick={() => setParams({ item: name }, "push")}
                      className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left font-mono text-xs ${
                        account === name ? "bg-sw-surface text-sw-fg" : "text-sw-fg2 hover:bg-sw-surface"
                      }`}
                    >
                      <span className="truncate">{name}</span>
                      <span className="text-sw-muted">{count}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </aside>

          <section className="space-y-3 lg:col-span-9" aria-label="Signal timeline">
            {filtered.length === 0 ? (
              <FilteredEmpty label="No signals match these filters." onClear={clearFilters} />
            ) : (
              <ol className="space-y-3">
                {filtered.map((signal) => (
                  <li key={signal.id} className={`${CARD} space-y-2`}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setParams({ item: signal.account }, "push")}
                        className="font-mono text-sm text-sw-fg hover:text-sw-accent"
                      >
                        {signal.account}
                      </button>
                      <span className="flex flex-wrap items-center gap-2 font-mono text-xs">
                        <span className={signal.tier === 1 ? "text-sw-accent" : signal.tier === 2 ? "text-sw-amber" : "text-sw-muted"}>
                          Tier {signal.tier}
                        </span>
                        <span className="text-sw-muted">{signal.type}</span>
                        <span className="text-sw-muted">{new Date(signal.signalDate).toLocaleDateString()}</span>
                      </span>
                    </div>
                    <p className="text-sm text-sw-fg2">{signal.icpReason || "No ICP reason recorded."}</p>
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      <a
                        href={signal.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-mono text-sw-accent hover:underline"
                      >
                        Evidence <ExternalLink className="h-3 w-3" aria-hidden />
                      </a>
                      {signal.assigneeId && <span className="font-mono text-sw-muted">Assigned: {signal.assigneeId}</span>}
                      <span className="font-mono text-sw-muted">{signal.firstParty ? "First-party" : "Third-party"}</span>
                    </div>
                  </li>
                ))}
              </ol>
            )}
            {query.hasNextPage && (
              <button type="button" className={BTN} onClick={() => void query.fetchNextPage()} disabled={query.isFetchingNextPage}>
                {query.isFetchingNextPage ? "Loading older signals…" : "Load older signals"}
              </button>
            )}
          </section>
        </div>
      )}

      <SlideOverDrawer open={account !== null} title={account ? `Dossier: ${account}` : ""} onClose={() => setParams({ item: null })}>
        {account !== null && (
          <div className="space-y-4">
            {dossier.length === 0 ? (
              <p className="text-sm text-sw-fg2">No loaded signals remain for this account.</p>
            ) : (
              dossier.map((signal) => (
                <section key={signal.id} className="space-y-2 rounded-md border border-sw-line p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
                    <span className="text-sw-fg">
                      Tier {signal.tier} · {signal.type}
                    </span>
                    <span className="text-sw-muted">{new Date(signal.signalDate).toLocaleDateString()}</span>
                  </div>
                  <p className="text-sm text-sw-fg2">{signal.icpReason || "No ICP reason recorded."}</p>
                  <p className="font-mono text-xs text-sw-muted">Signal age {staleMinutes(signal.signalDate)} days</p>
                  {canWrite ? (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-end gap-2">
                        <label className="text-xs text-sw-muted">
                          Assignee
                          <input
                            className={`${INPUT} mt-1 block h-8 w-44`}
                            value={assignee}
                            onChange={(event) => setAssignee(event.target.value)}
                            placeholder="Member ID"
                          />
                        </label>
                        <button
                          type="button"
                          className={BTN}
                          disabled={patchSignal.isPending}
                          onClick={() => patchSignal.mutate({ id: signal.id, body: { assigneeId: assignee.trim() ? assignee.trim() : null } })}
                        >
                          Assign
                        </button>
                        <button
                          type="button"
                          className={BTN_DANGER}
                          disabled={patchSignal.isPending}
                          onClick={() => patchSignal.mutate({ id: signal.id, body: { dismissed: true } })}
                        >
                          Dismiss
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="font-mono text-xs text-sw-muted">Read-only · assign and dismiss require config:write</p>
                  )}
                </section>
              ))
            )}
            {patchParts && (
              <div role="alert" className="rounded-md border border-sw-alert p-3 font-mono text-xs">
                <p className="text-sw-alert">{patchParts.message}</p>
                <p className="mt-1 text-sw-muted">
                  Code {patchParts.code}
                  {patchParts.requestId ? ` · Request ID ${patchParts.requestId}` : ""}
                </p>
              </div>
            )}
          </div>
        )}
      </SlideOverDrawer>
    </div>
  );
}

export function TimelineView() {
  return (
    <Suspense
      fallback={
        <div aria-busy="true" aria-label="Loading signals" className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-3"><RowsSkeleton rows={8} /></div>
          <div className="lg:col-span-9"><RowsSkeleton rows={8} /></div>
        </div>
      }
    >
      <Body />
    </Suspense>
  );
}
