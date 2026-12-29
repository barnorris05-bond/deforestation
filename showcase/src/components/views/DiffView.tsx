"use client";
import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DataTable, type Column, type TableState } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/EmptyState";
import { MetricCard } from "@/components/ui/MetricCard";
import { SlideOverDrawer } from "@/components/ui/SlideOverDrawer";
import { api } from "@/lib/apiClient";
import { keys } from "@/lib/queryKeys";
import { useRoleGate } from "@/hooks/useRoleGate";
import { useTabQuerySync } from "@/hooks/useTabQuerySync";
import {
  BTN, BTN_PRIMARY, CARD, FilteredEmpty, INPUT, RowsSkeleton, StaleStamp, ViewError, errorParts,
} from "./viewState";

interface SnapshotMeta { id: string; source: string; hash: string; takenAt: string }
interface DiffResult {
  added: { key: string; value: string }[];
  removed: { key: string; value: string }[];
  changed: { key: string; value: string; previous: string }[];
}
type ChangeKind = "added" | "removed" | "changed";
interface DiffRow { key: string; change: ChangeKind; value: string; previous: string | null }
const KINDS = ["all", "added", "removed", "changed"] as const;

function Body() {
  const { get, setParams } = useTabQuerySync();
  const { can } = useRoleGate();
  const canWrite = can("config:write");
  const client = useQueryClient();
  const sourceParam = get("dataset");
  const baseParam = get("base");
  const headParam = get("head");
  const kindParam = get("kind");
  const kind = (KINDS as readonly string[]).includes(kindParam ?? "") ? (kindParam as (typeof KINDS)[number]) : "all";
  const item = get("item");
  const [account, setAccount] = useState("");
  const [signalType, setSignalType] = useState("public_record");
  const [sourceUrl, setSourceUrl] = useState("");
  const [icpReason, setIcpReason] = useState("");
  const [firstParty, setFirstParty] = useState(false);
  const [floatValue, setFloatValue] = useState("");
  const [promoted, setPromoted] = useState(false);

  const snapshotsQuery = useQuery({
    queryKey: keys.snapshots,
    queryFn: ({ signal }) => api<SnapshotMeta[]>("snapshots", { signal }),
  });
  const snapshots = useMemo(() => snapshotsQuery.data?.data ?? [], [snapshotsQuery.data]);
  const sources = useMemo(() => Array.from(new Set(snapshots.map((snap) => snap.source))), [snapshots]);
  const source = sourceParam && sources.includes(sourceParam) ? sourceParam : sources[0] ?? null;
  const pool = useMemo(() => snapshots.filter((snap) => snap.source === source), [snapshots, source]);
  const head = headParam && pool.some((snap) => snap.id === headParam) ? headParam : pool[0]?.id ?? null;
  const base = baseParam && pool.some((snap) => snap.id === baseParam) ? baseParam : pool[1]?.id ?? null;

  const diffReady = base !== null && head !== null && base !== head;
  const diffQuery = useQuery({
    queryKey: keys.snapshotDiff(base ?? "none", head ?? "none"),
    queryFn: ({ signal }) => api<DiffResult>(`snapshots/diff?base=${base}&head=${head}`, { signal }),
    enabled: diffReady,
  });

  const rows = useMemo<DiffRow[]>(() => {
    const data = diffQuery.data?.data;
    if (!data) return [];
    const all: DiffRow[] = [
      ...data.added.map((row) => ({ key: row.key, change: "added" as const, value: row.value, previous: null })),
      ...data.removed.map((row) => ({ key: row.key, change: "removed" as const, value: row.value, previous: null })),
      ...data.changed.map((row) => ({ key: row.key, change: "changed" as const, value: row.value, previous: row.previous })),
    ];
    return all.filter((row) => kind === "all" || row.change === kind).sort((a, b) => a.key.localeCompare(b.key));
  }, [diffQuery.data, kind]);

  const selected = useMemo(() => {
    const data = diffQuery.data?.data;
    if (!data || !item) return null;
    const find = (list: { key: string; value: string }[], change: ChangeKind): DiffRow | null => {
      const found = list.find((row) => row.key === item);
      return found ? { key: found.key, change, value: found.value, previous: change === "changed" ? (found as { previous?: string }).previous ?? null : null } : null;
    };
    return find(data.added, "added") ?? find(data.removed, "removed") ?? find(data.changed, "changed");
  }, [diffQuery.data, item]);

  useEffect(() => {
    promote.reset();
    setPromoted(false);
    if (!selected) return;
    setAccount(selected.key.trim().toLowerCase().slice(0, 253));
    setSignalType("public_record");
    setSourceUrl(/^https?:\/\//.test(selected.value) ? selected.value : "");
    setIcpReason(`Snapshot change on ${selected.key}`.slice(0, 500));
    setFirstParty(false);
    setFloatValue("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item]);

  const promote = useMutation({
    mutationFn: () =>
      api<unknown>("signals", {
        method: "POST",
        json: {
          account: account.trim().toLowerCase(),
          type: signalType.trim(),
          signalDate: new Date().toISOString(),
          sourceUrl: sourceUrl.trim(),
          icpReason: icpReason.trim(),
          firstParty,
          highFit: floatValue === "high",
        },
      }),
    onSuccess: () => {
      setPromoted(true);
      void client.invalidateQueries({ queryKey: ["signals"] });
    },
  });

  const columns = useMemo<Column<DiffRow>[]>(
    () => [
      { id: "key", header: "Key", accessor: (row) => row.key, sortable: true },
      {
        id: "change",
        header: "Change",
        accessor: (row) => row.change,
        sortable: true,
        cell: (row) => (
          <span
            className={`font-mono text-xs ${
              row.change === "added" ? "text-sw-accent" : row.change === "removed" ? "text-sw-alert" : "text-sw-amber"
            }`}
          >
            {row.change}
          </span>
        ),
      },
      { id: "previous", header: "Previous", accessor: (row) => row.previous ?? "—" },
      { id: "value", header: "Value", accessor: (row) => row.value },
      {
        id: "promote",
        header: "Promote",
        accessor: () => null,
        filterable: false,
        cell: (row) =>
          canWrite && row.change !== "removed" ? (
            <button
              type="button"
              className={BTN}
              onClick={(event) => {
                event.stopPropagation();
                setParams({ item: row.key }, "push");
              }}
            >
              Promote
            </button>
          ) : (
            <span className="text-sw-muted">—</span>
          ),
      },
    ],
    [canWrite, setParams],
  );

  const [sortId, sortDir] = (get("sort") ?? "").split(":");
  const state: TableState = {
    query: get("q") ?? "",
    sort: sortId ? { id: sortId, dir: sortDir === "desc" ? "desc" : "asc" } : null,
    page: Number(get("page")) || 1,
  };

  const data = diffQuery.data?.data;
  const promoteParts = promote.error ? errorParts(promote.error) : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs uppercase tracking-wide text-sw-muted" htmlFor="diff-source">
            Source
          </label>
          <select
            id="diff-source"
            className={INPUT}
            value={source ?? ""}
            onChange={(event) => setParams({ dataset: event.target.value, base: null, head: null, item: null })}
            disabled={sources.length === 0}
          >
            {sources.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          <label className="text-xs text-sw-muted" htmlFor="diff-base">
            Base
            <select
              id="diff-base"
              className={`${INPUT} ml-2 h-8`}
              value={base ?? ""}
              onChange={(event) => setParams({ base: event.target.value || null, item: null })}
              disabled={pool.length < 2}
            >
              {pool.map((snap) => (
                <option key={snap.id} value={snap.id}>
                  {new Date(snap.takenAt).toLocaleString()} · {snap.hash.slice(0, 8)}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-sw-muted" htmlFor="diff-head">
            Head
            <select
              id="diff-head"
              className={`${INPUT} ml-2 h-8`}
              value={head ?? ""}
              onChange={(event) => setParams({ head: event.target.value || null, item: null })}
              disabled={pool.length < 2}
            >
              {pool.map((snap) => (
                <option key={snap.id} value={snap.id}>
                  {new Date(snap.takenAt).toLocaleString()} · {snap.hash.slice(0, 8)}
                </option>
              ))}
            </select>
          </label>
          <label className="sr-only" htmlFor="diff-kind">
            Change type
          </label>
          <select
            id="diff-kind"
            className={INPUT}
            value={kind}
            onChange={(event) => setParams({ kind: event.target.value === "all" ? null : event.target.value })}
          >
            {KINDS.map((value) => (
              <option key={value} value={value}>
                {value === "all" ? "All changes" : value}
              </option>
            ))}
          </select>
        </div>
        <StaleStamp updatedAt={Math.max(snapshotsQuery.dataUpdatedAt, diffQuery.dataUpdatedAt)} intervalMs={60_000} />
      </div>

      {snapshotsQuery.isPending ? (
        <div aria-busy="true" aria-label="Loading snapshots" className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-3"><RowsSkeleton rows={5} /></div>
          <div className="lg:col-span-9"><RowsSkeleton rows={9} /></div>
        </div>
      ) : snapshotsQuery.isError ? (
        <ViewError error={snapshotsQuery.error} onRetry={() => void snapshotsQuery.refetch()} />
      ) : snapshots.length < 2 || !source || pool.length < 2 ? (
        <EmptyState
          title="Two snapshots are required to diff."
          description="Snapshots are written by the sync worker or POST /api/snapshots. Pick a source with at least two snapshots."
        />
      ) : !diffReady ? (
        <EmptyState
          title="Two snapshots are required to diff."
          description="Select two different snapshots of the same source."
          action={
            <button type="button" className={BTN} onClick={() => setParams({ base: null, head: null })}>
              Use latest two snapshots
            </button>
          }
        />
      ) : diffQuery.isPending ? (
        <div aria-busy="true" aria-label="Loading diff" className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-3"><RowsSkeleton rows={5} /></div>
          <div className="lg:col-span-9"><RowsSkeleton rows={9} /></div>
        </div>
      ) : diffQuery.isError ? (
        <ViewError error={diffQuery.error} onRetry={() => void diffQuery.refetch()} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <MetricCard label="Added" value={String(data?.added.length ?? 0)} />
            <MetricCard label="Removed" value={String(data?.removed.length ?? 0)} />
            <MetricCard label="Changed" value={String(data?.changed.length ?? 0)} />
          </div>
          {rows.length === 0 ? (
            kind !== "all" ? (
              <FilteredEmpty label="No rows match this change type." onClear={() => setParams({ kind: null })} />
            ) : (
              <EmptyState title="No differences between these snapshots." description="Both snapshots contain the same keys and values." />
            )
          ) : (
            <DataTable
              caption="Snapshot diff rows"
              rows={rows}
              columns={columns}
              rowKey={(row) => `${row.change}:${row.key}`}
              state={state}
              onStateChange={(next) =>
                setParams({
                  q: next.query,
                  sort: next.sort ? `${next.sort.id}:${next.sort.dir}` : null,
                  page: next.page > 1 ? next.page : null,
                })
              }
              onRowOpen={(row) => setParams({ item: row.key }, "push")}
              emptyTitle="No diff rows"
            />
          )}
        </>
      )}

      <SlideOverDrawer open={selected !== null} title={selected ? `Diff: ${selected.key}` : ""} onClose={() => setParams({ item: null })}>
        {selected && (
          <div className="space-y-4">
            <dl className="grid grid-cols-[7rem_1fr] gap-2 text-sm">
              <dt className="text-sw-muted">Change</dt>
              <dd className="font-mono">{selected.change}</dd>
              <dt className="text-sw-muted">Key</dt>
              <dd className="break-all font-mono text-xs">{selected.key}</dd>
              {selected.previous !== null && (
                <>
                  <dt className="text-sw-muted">Previous</dt>
                  <dd className="break-all font-mono text-xs text-sw-alert">{selected.previous}</dd>
                </>
              )}
              <dt className="text-sw-muted">Value</dt>
              <dd className="break-all font-mono text-xs text-sw-accent">{selected.value}</dd>
            </dl>

            {selected.change === "removed" ? (
              <p className="text-sm text-sw-fg2">Removed rows cannot be promoted to a signal.</p>
            ) : canWrite ? (
              <form
                className="space-y-3 border-t border-sw-line pt-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  promote.mutate();
                }}
              >
                <h3 className="text-sm font-medium">Promote to signal</h3>
                <label className="block text-sm">
                  Account
                  <input className={`${INPUT} mt-1 w-full`} value={account} onChange={(event) => setAccount(event.target.value)} required minLength={3} maxLength={253} />
                </label>
                <label className="block text-sm">
                  Signal type
                  <input className={`${INPUT} mt-1 w-full font-mono`} value={signalType} onChange={(event) => setSignalType(event.target.value)} required maxLength={64} />
                </label>
                <label className="block text-sm">
                  Source URL
                  <input className={`${INPUT} mt-1 w-full font-mono text-xs`} type="url" value={sourceUrl} onChange={(event) => setSourceUrl(event.target.value)} required placeholder="https://…" />
                </label>
                <label className="block text-sm">
                  ICP reason
                  <textarea
                    className="mt-1 min-h-20 w-full rounded-md border border-sw-line bg-transparent p-2 text-sm"
                    value={icpReason}
                    onChange={(event) => setIcpReason(event.target.value)}
                    maxLength={500}
                  />
                </label>
                <fieldset className="flex flex-wrap gap-4 text-sm">
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={firstParty} onChange={(event) => setFirstParty(event.target.checked)} />
                    First-party
                  </label>
                  <label className="block text-xs text-sw-muted">
                    Fit
                    <select className={`${INPUT} ml-2 h-8`} value={floatValue} onChange={(event) => setFloatValue(event.target.value)}>
                      <option value="">Default fit</option>
                      <option value="high">High-fit sub-vertical</option>
                    </select>
                  </label>
                </fieldset>
                {promoteParts && (
                  <div role="alert" className="rounded-md border border-sw-alert p-3 font-mono text-xs">
                    <p className="text-sw-alert">{promoteParts.message}</p>
                    <p className="mt-1 text-sw-muted">
                      Code {promoteParts.code}
                      {promoteParts.requestId ? ` · Request ID ${promoteParts.requestId}` : ""}
                    </p>
                  </div>
                )}
                {promoted && (
                  <p role="status" className="font-mono text-xs text-sw-accent">
                    Signal ingested. Tier is computed from first-party, volume and fit rules.
                  </p>
                )}
                <button type="submit" className={BTN_PRIMARY} disabled={promote.isPending}>
                  {promote.isPending ? "Promoting…" : "Promote to signal"}
                </button>
              </form>
            ) : (
              <p className="font-mono text-xs text-sw-muted">Read-only · promoting a row requires config:write</p>
            )}
          </div>
        )}
      </SlideOverDrawer>
    </div>
  );
}

export function DiffView() {
  return (
    <Suspense
      fallback={
        <div aria-busy="true" aria-label="Loading snapshots" className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-3"><RowsSkeleton rows={5} /></div>
          <div className="lg:col-span-9"><RowsSkeleton rows={9} /></div>
        </div>
      }
    >
      <Body />
    </Suspense>
  );
}
