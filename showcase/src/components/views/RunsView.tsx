"use client";
import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, Copy, Download, RefreshCw, RotateCcw } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { api } from "@/lib/apiClient";
import { keys } from "@/lib/queryKeys";
import { useEventStream } from "@/hooks/useEventStream";
import { useRoleGate } from "@/hooks/useRoleGate";
import { useTabQuerySync } from "@/hooks/useTabQuerySync";
import {
  BTN, BTN_PRIMARY, CARD, FilteredEmpty, INPUT, RowsSkeleton, StaleStamp, ViewError, errorParts,
} from "./viewState";

type RunStatus = "queued" | "running" | "succeeded" | "failed" | "cancelled" | "paused_budget";
const STATUSES: RunStatus[] = ["queued", "running", "succeeded", "failed", "cancelled", "paused_budget"];
const STATUS_TONE: Record<RunStatus, string> = {
  queued: "text-sw-muted",
  running: "text-sw-accent",
  succeeded: "text-sw-accent",
  failed: "text-sw-alert",
  cancelled: "text-sw-amber",
  paused_budget: "text-sw-amber",
};

interface RunDto {
  id: string;
  skillSlug: string;
  status: RunStatus;
  stages: unknown;
  costUsd: string | number;
  maxCostUsd: string | number;
  error: string | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

function stageLine(stage: unknown, index: number): string {
  if (typeof stage !== "object" || stage === null) return `stage ${index + 1} ${JSON.stringify(stage)}`;
  const record = stage as Record<string, unknown>;
  const name = typeof record.name === "string" ? record.name : `Stage ${index + 1}`;
  const parts = Object.entries(record)
    .filter(([key]) => key !== "name")
    .map(([key, value]) => `${key}=${typeof value === "object" ? JSON.stringify(value) : String(value)}`);
  return parts.length ? `stage ${index + 1} ${name} ${parts.join(" ")}` : `stage ${index + 1} ${name}`;
}

function logLines(run: RunDto): string[] {
  const lines: string[] = [];
  lines.push(`run ${run.id} skill=${run.skillSlug} status=${run.status}`);
  lines.push(
    `created=${run.createdAt}${run.startedAt ? ` started=${run.startedAt}` : ""}${run.finishedAt ? ` finished=${run.finishedAt}` : ""}`,
  );
  lines.push(`cost=${Number(run.costUsd).toFixed(4)} cap=${Number(run.maxCostUsd).toFixed(2)} USD`);
  const stages = Array.isArray(run.stages) ? run.stages : [];
  stages.forEach((stage, index) => lines.push(stageLine(stage, index)));
  if (run.error) lines.push(`error ${run.error}`);
  if (run.status === "queued") lines.push("waiting for worker to claim this run");
  if (run.status === "running") lines.push("running; log tail refreshes while the run is active");
  return lines;
}

function Body() {
  const { get, setParams } = useTabQuerySync();
  const { can } = useRoleGate();
  const canRun = can("run:execute");
  const client = useQueryClient();
  const statusParam = get("status");
  const statusFilter = STATUSES.includes(statusParam as RunStatus) ? (statusParam as RunStatus) : "";
  const q = get("q") ?? "";
  const selectedId = get("item");
  const [follow, setFollow] = useState(true);
  const [copied, setCopied] = useState(false);
  const [liveLines, setLiveLines] = useState<string[]>([]);
  const terminalRef = useRef<HTMLPreElement>(null);

  const listQuery = useInfiniteQuery({
    queryKey: keys.runs(statusFilter),
    initialPageParam: "",
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({ limit: "20" });
      if (pageParam) params.set("cursor", pageParam);
      if (statusFilter) params.set("status", statusFilter);
      return api<RunDto[]>(`runs?${params}`, { signal });
    },
    getNextPageParam: (last) => last.meta?.nextCursor ?? undefined,
    refetchInterval: 15_000,
  });
  const runs = useMemo(() => listQuery.data?.pages.flatMap((page) => page.data) ?? [], [listQuery.data]);
  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return runs;
    return runs.filter((run) => `${run.skillSlug} ${run.id} ${run.status}`.toLowerCase().includes(term));
  }, [runs, q]);

  const detailQuery = useQuery({
    queryKey: keys.run(selectedId ?? "none"),
    queryFn: ({ signal }) => api<RunDto>(`runs/${selectedId}`, { signal }),
    enabled: selectedId !== null,
    refetchInterval: (query) => {
      const run = query.state.data?.data;
      return run && (run.status === "queued" || run.status === "running") ? 5_000 : false;
    },
  });
  const selected = detailQuery.data?.data ?? null;

  const streamConnected = useEventStream(selectedId ? `run:${selectedId}` : null, (event) => {
    if (event.type === "log") {
      const level = typeof event.payload.level === "string" ? event.payload.level : "info";
      const message = typeof event.payload.message === "string" ? event.payload.message : JSON.stringify(event.payload);
      setLiveLines((previous) => [...previous.slice(-199), `[${level}] ${message}`]);
    } else {
      if (selectedId) void client.invalidateQueries({ queryKey: keys.run(selectedId) });
      void client.invalidateQueries({ queryKey: ["agents"] });
    }
  });

  const lines = useMemo(() => (selected ? logLines(selected) : []), [selected]);
  const logText = [...lines, ...liveLines].join("\n");

  const control = useMutation({
    mutationFn: ({ id, action }: { id: string; action: "cancel" | "retry" }) =>
      api<null>(`runs/${id}`, { method: "PATCH", json: { action } }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ["agents"] }),
  });

  useEffect(() => {
    control.reset();
    setCopied(false);
    setLiveLines([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  useEffect(() => {
    if (!follow || !terminalRef.current) return;
    terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
  }, [follow, logText]);

  const hasFilters = statusFilter !== "" || q.trim() !== "";
  const controlParts = control.error ? errorParts(control.error) : null;
  const canCancel = selected !== null && (selected.status === "queued" || selected.status === "running");
  const canRetry = selected !== null && (selected.status === "failed" || selected.status === "cancelled" || selected.status === "paused_budget");

  const copyLogs = async () => {
    try {
      await navigator.clipboard.writeText(logText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };
  const downloadLogs = () => {
    if (!selected) return;
    const blob = new Blob([logText], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `run-${selected.id}.log`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs uppercase tracking-wide text-sw-muted" htmlFor="run-status">
            Status
          </label>
          <select
            id="run-status"
            className={INPUT}
            value={statusFilter}
            onChange={(event) => setParams({ status: event.target.value || null, item: null })}
          >
            <option value="">All statuses</option>
            {STATUSES.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
          <input
            type="search"
            aria-label="Search loaded runs"
            placeholder="Search loaded runs"
            value={q}
            onChange={(event) => setParams({ q: event.target.value })}
            className={`${INPUT} w-52`}
          />
          <button type="button" className={BTN} onClick={() => void listQuery.refetch()} disabled={listQuery.isFetching}>
            <RefreshCw className={`h-3.5 w-3.5 ${listQuery.isFetching ? "animate-spin motion-reduce:animate-none" : ""}`} aria-hidden />
            Refresh
          </button>
        </div>
        <StaleStamp updatedAt={listQuery.dataUpdatedAt} intervalMs={15_000} />
      </div>

      {listQuery.isPending ? (
        <div aria-busy="true" aria-label="Loading runs" className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-5"><RowsSkeleton rows={8} /></div>
          <div className="lg:col-span-7"><RowsSkeleton rows={10} /></div>
        </div>
      ) : listQuery.isError ? (
        <ViewError error={listQuery.error} onRetry={() => void listQuery.refetch()} />
      ) : runs.length === 0 && !hasFilters ? (
        <EmptyState
          title="No runs queued."
          description="Launch a skill from the catalog to queue a run."
          action={
            <Link href="/app/agents/catalog" className={BTN_PRIMARY}>
              Open catalog
            </Link>
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-12">
          <section className={`${CARD} lg:col-span-5`} aria-labelledby="run-queue-heading">
            <div className="flex items-center justify-between gap-2">
              <h2 id="run-queue-heading" className="text-sm font-medium">
                Run queue
              </h2>
              <span className="font-mono text-xs text-sw-muted">{filtered.length} loaded</span>
            </div>
            {filtered.length === 0 ? (
              <div className="mt-3">
                <FilteredEmpty label="No runs match these filters." onClear={() => setParams({ status: null, q: null })} />
              </div>
            ) : (
              <ul className="mt-3 max-h-[34rem] divide-y divide-sw-line overflow-y-auto">
                {filtered.map((run) => {
                  const active = run.id === selectedId;
                  return (
                    <li key={run.id}>
                      <button
                        type="button"
                        aria-current={active ? "true" : undefined}
                        onClick={() => setParams({ item: run.id }, "push")}
                        className={`flex w-full flex-wrap items-center justify-between gap-2 px-2 py-2.5 text-left ${
                          active ? "bg-sw-surface" : "hover:bg-sw-surface"
                        }`}
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-mono text-xs text-sw-fg">{run.skillSlug}</span>
                          <span className="block font-mono text-[11px] text-sw-muted">{new Date(run.createdAt).toLocaleString()}</span>
                        </span>
                        <span className={`font-mono text-xs ${STATUS_TONE[run.status]}`}>{run.status}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {listQuery.hasNextPage && (
              <button
                type="button"
                className={`${BTN} mt-3`}
                onClick={() => void listQuery.fetchNextPage()}
                disabled={listQuery.isFetchingNextPage}
              >
                {listQuery.isFetchingNextPage ? "Loading more…" : "Load more runs"}
              </button>
            )}
          </section>

          <section className={`${CARD} lg:col-span-7`} aria-labelledby="run-inspector-heading">
            <h2 id="run-inspector-heading" className="text-sm font-medium">
              Run inspector
            </h2>
            {!selectedId ? (
              <p className="mt-3 text-sm text-sw-fg2">Select a run from the queue to inspect its metadata and logs.</p>
            ) : detailQuery.isPending ? (
              <div className="mt-3" aria-busy="true" aria-label="Loading run">
                <RowsSkeleton rows={10} />
              </div>
            ) : detailQuery.isError ? (
              <div className="mt-3">
                <ViewError error={detailQuery.error} onRetry={() => void detailQuery.refetch()} />
              </div>
            ) : selected ? (
              <div className="mt-3 space-y-4">
                <dl className="grid grid-cols-[7rem_1fr] gap-2 text-sm">
                  <dt className="text-sw-muted">Run ID</dt>
                  <dd className="break-all font-mono text-xs">{selected.id}</dd>
                  <dt className="text-sw-muted">Skill</dt>
                  <dd className="font-mono text-xs">{selected.skillSlug}</dd>
                  <dt className="text-sw-muted">Status</dt>
                  <dd className={`font-mono text-xs ${STATUS_TONE[selected.status]}`}>{selected.status}</dd>
                  <dt className="text-sw-muted">Cost</dt>
                  <dd className="font-mono text-xs">
                    ${Number(selected.costUsd).toFixed(4)} of ${Number(selected.maxCostUsd).toFixed(2)} cap
                  </dd>
                  <dt className="text-sw-muted">Started</dt>
                  <dd className="font-mono text-xs">{selected.startedAt ? new Date(selected.startedAt).toLocaleString() : "—"}</dd>
                  <dt className="text-sw-muted">Finished</dt>
                  <dd className="font-mono text-xs">{selected.finishedAt ? new Date(selected.finishedAt).toLocaleString() : "—"}</dd>
                  {selected.error && (
                    <>
                      <dt className="text-sw-muted">Error</dt>
                      <dd className="break-words font-mono text-xs text-sw-alert">{selected.error}</dd>
                    </>
                  )}
                </dl>

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2 text-xs uppercase tracking-wide text-sw-muted">
                      Log terminal
                      {selected && (
                        <span className={`inline-flex items-center gap-1 font-mono normal-case ${streamConnected ? "text-sw-accent" : "text-sw-muted"}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${streamConnected ? "bg-sw-accent" : "bg-sw-muted"}`} aria-hidden />
                          {streamConnected ? "stream live" : "stream offline"}
                        </span>
                      )}
                    </h3>
                    <div className="flex flex-wrap items-center gap-2">
                      <button type="button" className={BTN} aria-pressed={follow} onClick={() => setFollow((value) => !value)}>
                        {follow ? "Follow: on" : "Follow: off"}
                      </button>
                      <button type="button" className={BTN} onClick={() => void copyLogs()}>
                        <Copy className="h-3.5 w-3.5" aria-hidden /> {copied ? "Copied" : "Copy"}
                      </button>
                      <button type="button" className={BTN} onClick={downloadLogs}>
                        <Download className="h-3.5 w-3.5" aria-hidden /> Download
                      </button>
                    </div>
                  </div>
                  <pre
                    ref={terminalRef}
                    tabIndex={0}
                    aria-label="Run log terminal"
                    className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-md border border-sw-line bg-sw-surface p-3 font-mono text-xs leading-relaxed"
                  >
                    {logText}
                  </pre>
                </div>

                {canRun ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      className={BTN}
                      disabled={!canCancel || control.isPending}
                      onClick={() => control.mutate({ id: selected.id, action: "cancel" })}
                    >
                      <Ban className="h-3.5 w-3.5" aria-hidden /> Cancel run
                    </button>
                    <button
                      type="button"
                      className={BTN_PRIMARY}
                      disabled={!canRetry || control.isPending}
                      onClick={() => control.mutate({ id: selected.id, action: "retry" })}
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Retry run
                    </button>
                  </div>
                ) : (
                  <p className="font-mono text-xs text-sw-muted">Read-only · requires run:execute</p>
                )}
                {controlParts && (
                  <div role="alert" className="rounded-md border border-sw-alert p-3 font-mono text-xs">
                    <p className="text-sw-alert">{controlParts.message}</p>
                    <p className="mt-1 text-sw-muted">
                      Code {controlParts.code}
                      {controlParts.requestId ? ` · Request ID ${controlParts.requestId}` : ""}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <p className="mt-3 text-sm text-sw-fg2">Run not found in the loaded queue.</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

export function RunsView() {
  return (
    <Suspense
      fallback={
        <div aria-busy="true" aria-label="Loading runs" className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-5"><RowsSkeleton rows={8} /></div>
          <div className="lg:col-span-7"><RowsSkeleton rows={10} /></div>
        </div>
      }
    >
      <Body />
    </Suspense>
  );
}
