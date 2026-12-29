"use client";
import React, { Suspense, useMemo, useRef, useState } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { Pause, Play, RefreshCw } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { SlideOverDrawer } from "@/components/ui/SlideOverDrawer";
import { api } from "@/lib/apiClient";
import { keys } from "@/lib/queryKeys";
import { useEventStream } from "@/hooks/useEventStream";
import { useTabQuerySync } from "@/hooks/useTabQuerySync";
import { BTN, CARD, FilteredEmpty, INPUT, RowsSkeleton, StaleStamp, ViewError } from "./viewState";

interface EventDto {
  id: string;
  type: string;
  payload: Record<string, unknown>;
  ts: string;
}

function summarize(event: EventDto): string {
  const entries = Object.entries(event.payload);
  if (entries.length === 0) return event.type;
  return entries.map(([key, value]) => `${key}=${typeof value === "object" ? JSON.stringify(value) : String(value)}`).join(" · ");
}

function Body() {
  const { get, setParams } = useTabQuerySync();
  const client = useQueryClient();
  const typeFilter = get("kind") ?? "all";
  const search = get("q") ?? "";
  const selectedId = get("item");
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  pausedRef.current = paused;

  const query = useInfiniteQuery({
    queryKey: keys.activity,
    initialPageParam: "",
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({ limit: "50" });
      if (pageParam) params.set("cursor", pageParam);
      if (typeFilter !== "all") params.set("type", typeFilter);
      return api<EventDto[]>(`events?${params}`, { signal });
    },
    getNextPageParam: (last) => last.meta?.nextCursor ?? undefined,
  });

  const connected = useEventStream(paused ? null : "activity", () => {
    if (pausedRef.current) return;
    void client.invalidateQueries({ queryKey: ["overview"] });
  });

  const events = useMemo(() => query.data?.pages.flatMap((page) => page.data) ?? [], [query.data]);
  const types = useMemo(() => {
    const set = new Set(events.map((event) => event.type));
    if (typeFilter !== "all") set.add(typeFilter);
    return Array.from(set).sort();
  }, [events, typeFilter]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return events.filter((event) => {
      if (typeFilter !== "all" && event.type !== typeFilter) return false;
      if (!q) return true;
      return `${event.type} ${event.id} ${summarize(event)}`.toLowerCase().includes(q);
    });
  }, [events, search, typeFilter]);

  const selected = events.find((event) => event.id === selectedId) ?? null;
  const mix = useMemo(() => {
    const counts = new Map<string, number>();
    for (const event of events) counts.set(event.type, (counts.get(event.type) ?? 0) + 1);
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [events]);

  const hasFilters = typeFilter !== "all" || search.trim() !== "";
  const clearFilters = () => setParams({ kind: null, q: null });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border border-sw-line px-2 py-1 font-mono text-xs ${connected ? "text-sw-accent" : "text-sw-muted"}`}
            title={connected ? "Live stream connected" : "Live stream reconnecting"}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${connected ? "bg-sw-accent" : "bg-sw-muted"}`} aria-hidden />
            {paused ? "Paused" : connected ? "Live" : "Stream offline"}
          </span>
          <button type="button" className={BTN} aria-pressed={paused} onClick={() => setPaused((value) => !value)}>
            {paused ? <Play className="h-3.5 w-3.5" aria-hidden /> : <Pause className="h-3.5 w-3.5" aria-hidden />}
            {paused ? "Resume" : "Pause"}
          </button>
          <button type="button" className={BTN} onClick={() => void query.refetch()} disabled={query.isFetching}>
            <RefreshCw className={`h-3.5 w-3.5 ${query.isFetching ? "animate-spin motion-reduce:animate-none" : ""}`} aria-hidden />
            Refresh
          </button>
        </div>
        <StaleStamp updatedAt={query.dataUpdatedAt} intervalMs={30_000} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={typeFilter === "all"}
          onClick={() => setParams({ kind: null })}
          className={`rounded-full border px-2.5 py-1 font-mono text-xs ${typeFilter === "all" ? "border-sw-active text-sw-fg" : "border-sw-line text-sw-muted hover:text-sw-fg"}`}
        >
          All types
        </button>
        {types.map((type) => (
          <button
            key={type}
            type="button"
            aria-pressed={typeFilter === type}
            onClick={() => setParams({ kind: type })}
            className={`rounded-full border px-2.5 py-1 font-mono text-xs ${typeFilter === type ? "border-sw-active text-sw-fg" : "border-sw-line text-sw-muted hover:text-sw-fg"}`}
          >
            {type}
          </button>
        ))}
        <input
          type="search"
          aria-label="Search loaded activity"
          placeholder="Search loaded activity"
          value={search}
          onChange={(event) => setParams({ q: event.target.value })}
          className={`${INPUT} ml-auto w-full max-w-xs`}
        />
      </div>

      {query.isPending ? (
        <div aria-busy="true" aria-label="Loading activity" className="space-y-2">
          <RowsSkeleton rows={8} />
        </div>
      ) : query.isError ? (
        <ViewError error={query.error} onRetry={() => void query.refetch()} />
      ) : events.length === 0 && !hasFilters ? (
        <EmptyState
          title="No activity in this window."
          description="Events appear here when runs, alerts or signals are emitted."
          action={
            <button type="button" className={BTN} onClick={() => void query.refetch()}>
              Check again
            </button>
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-12">
          <section className={`${CARD} lg:col-span-9`} aria-label="Activity events">
            {filtered.length === 0 ? (
              <FilteredEmpty label="No events match these filters." onClear={clearFilters} />
            ) : (
              <ul className="divide-y divide-sw-line">
                {filtered.map((event) => (
                  <li key={event.id}>
                    <button
                      type="button"
                      onClick={() => setParams({ item: event.id }, "push")}
                      className="flex w-full items-start gap-3 px-1 py-2.5 text-left hover:bg-sw-surface"
                    >
                      <time className="w-36 shrink-0 font-mono text-xs text-sw-muted" dateTime={event.ts}>
                        {new Date(event.ts).toLocaleString()}
                      </time>
                      <span className="w-40 shrink-0 truncate font-mono text-xs text-sw-accent">{event.type}</span>
                      <span className="min-w-0 flex-1 truncate font-mono text-xs text-sw-fg2">{summarize(event)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {query.hasNextPage && (
              <button type="button" className={`${BTN} mt-3`} onClick={() => void query.fetchNextPage()} disabled={query.isFetchingNextPage}>
                {query.isFetchingNextPage ? "Loading older events…" : "Load older"}
              </button>
            )}
          </section>
          <aside className={`${CARD} lg:col-span-3`} aria-labelledby="event-mix-heading">
            <h2 id="event-mix-heading" className="text-sm font-medium">
              Event mix
            </h2>
            <p className="mt-1 text-xs text-sw-fg2">Counts from the {events.length} loaded events.</p>
            {mix.length === 0 ? (
              <p className="mt-3 text-sm text-sw-muted">No events loaded.</p>
            ) : (
              <dl className="mt-3 space-y-2 text-sm">
                {mix.map(([type, count]) => (
                  <div key={type} className="flex justify-between gap-2">
                    <dt className="truncate font-mono text-xs text-sw-fg2">{type}</dt>
                    <dd className="font-mono">{count}</dd>
                  </div>
                ))}
              </dl>
            )}
          </aside>
        </div>
      )}

      <SlideOverDrawer open={selected !== null} title={selected ? selected.type : ""} onClose={() => setParams({ item: null })}>
        {selected && (
          <div className="space-y-4">
            <dl className="grid grid-cols-[7rem_1fr] gap-2 text-sm">
              <dt className="text-sw-muted">Event ID</dt>
              <dd className="break-all font-mono text-xs">{selected.id}</dd>
              <dt className="text-sw-muted">Type</dt>
              <dd className="font-mono text-xs">{selected.type}</dd>
              <dt className="text-sw-muted">Time</dt>
              <dd className="font-mono text-xs">{new Date(selected.ts).toUTCString()}</dd>
            </dl>
            <div>
              <h3 className="text-xs uppercase tracking-wide text-sw-muted">Payload</h3>
              <pre className="mt-2 overflow-x-auto rounded-md border border-sw-line bg-sw-surface p-3 font-mono text-xs">
                {JSON.stringify(selected.payload, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </SlideOverDrawer>
    </div>
  );
}

export function ActivityView() {
  return (
    <Suspense fallback={<RowsSkeleton rows={8} />}>
      <Body />
    </Suspense>
  );
}
