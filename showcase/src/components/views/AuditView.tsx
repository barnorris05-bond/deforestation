"use client";
import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { DataTable, type Column, type TableState } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/EmptyState";
import { SlideOverDrawer } from "@/components/ui/SlideOverDrawer";
import { api } from "@/lib/apiClient";
import { keys } from "@/lib/queryKeys";
import { useRoleGate } from "@/hooks/useRoleGate";
import { useTabQuerySync } from "@/hooks/useTabQuerySync";
import {
  BTN, BTN_PRIMARY, CARD, FilteredEmpty, INPUT, RowsSkeleton, StaleStamp, ViewError, errorParts,
} from "./viewState";

interface AuditLogDto {
  id: string;
  actorId: string;
  action: string;
  target: string;
  diff: unknown;
  ip: string;
  createdAt: string;
}
interface Policies { sessionHours: number; ipAllowlist: string[] }
const IP = /^(\d{1,3}\.){3}\d{1,3}$|^[0-9a-fA-F:]+$/;

function csvCell(value: string): string {
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function Body() {
  const { get, setParams } = useTabQuerySync();
  const { can } = useRoleGate();
  const canExport = can("data:export");
  const canManage = can("member:manage");
  const client = useQueryClient();
  const actorFilter = get("actor") ?? "";
  const actionFilter = get("action") ?? "";
  const item = get("item");
  const [sessionHours, setSessionHours] = useState("8");
  const [ipsText, setIpsText] = useState("");
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [exportError, setExportError] = useState<string | null>(null);

  const query = useInfiniteQuery({
    queryKey: keys.audit(`${actorFilter}|${actionFilter}`),
    initialPageParam: "",
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({ limit: "50" });
      if (pageParam) params.set("cursor", pageParam);
      if (actorFilter) params.set("actor", actorFilter);
      if (actionFilter) params.set("action", actionFilter);
      return api<AuditLogDto[]>(`audit?${params}`, { signal });
    },
    getNextPageParam: (last) => last.meta?.nextCursor ?? undefined,
  });
  const logs = useMemo(() => query.data?.pages.flatMap((page) => page.data) ?? [], [query.data]);
  const actions = useMemo(() => Array.from(new Set(logs.map((log) => log.action))).sort(), [logs]);
  const selected = logs.find((log) => log.id === item) ?? null;

  const policiesQuery = useQuery({
    queryKey: keys.policies,
    queryFn: ({ signal }) => api<Policies>("policies", { signal }),
  });
  const policies = policiesQuery.data?.data ?? null;

  useEffect(() => {
    if (!policies) return;
    setSessionHours(String(policies.sessionHours));
    setIpsText(policies.ipAllowlist.join("\n"));
  }, [policies]);

  const savePolicies = useMutation({
    mutationFn: (body: Policies) => api<null>("policies", { method: "PATCH", json: body }),
    onSuccess: () => {
      setFormErrors([]);
      void client.invalidateQueries({ queryKey: keys.policies });
    },
  });

  const columns = useMemo<Column<AuditLogDto>[]>(
    () => [
      {
        id: "createdAt",
        header: "Time",
        accessor: (row) => row.createdAt,
        sortable: true,
        cell: (row) => <span className="font-mono text-xs">{new Date(row.createdAt).toLocaleString()}</span>,
      },
      { id: "actorId", header: "Actor", accessor: (row) => row.actorId, sortable: true },
      { id: "action", header: "Action", accessor: (row) => row.action, sortable: true },
      { id: "target", header: "Target", accessor: (row) => row.target },
      { id: "ip", header: "IP", accessor: (row) => row.ip },
    ],
    [],
  );

  const [sortId, sortDir] = (get("sort") ?? "").split(":");
  const state: TableState = {
    query: get("q") ?? "",
    sort: sortId ? { id: sortId, dir: sortDir === "desc" ? "desc" : "asc" } : null,
    page: Number(get("page")) || 1,
  };

  const hasFilters = actorFilter !== "" || actionFilter !== "" || (get("q") ?? "").trim() !== "";
  const clearFilters = () => setParams({ actor: null, action: null, q: null, page: null });

  const exportCsv = () => {
    setExportError(null);
    if (logs.length === 0) return;
    const header = ["id", "createdAt", "actorId", "action", "target", "ip"];
    const rows = logs.map((log) => [log.id, log.createdAt, log.actorId, log.action, log.target, log.ip]);
    const csv = [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "audit-log.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const submitPolicies = (event: React.FormEvent) => {
    event.preventDefault();
    const hours = Number(sessionHours);
    const list = ipsText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
    const errors: string[] = [];
    if (!Number.isInteger(hours) || hours < 1 || hours > 24) errors.push("Session hours must be an integer from 1 to 24.");
    for (const ip of list) if (!IP.test(ip)) errors.push(`Not an IP address: ${ip}`);
    setFormErrors(errors);
    if (errors.length > 0) return;
    savePolicies.mutate({ sessionHours: hours, ipAllowlist: list });
  };

  const policyParts = savePolicies.error ? errorParts(savePolicies.error) : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs uppercase tracking-wide text-sw-muted" htmlFor="audit-actor">
            Actor
          </label>
          <input
            id="audit-actor"
            className={`${INPUT} w-44`}
            placeholder="Actor ID"
            value={actorFilter}
            onChange={(event) => setParams({ actor: event.target.value })}
          />
          <label className="text-xs uppercase tracking-wide text-sw-muted" htmlFor="audit-action">
            Action
          </label>
          <input
            id="audit-action"
            list="audit-actions"
            className={`${INPUT} w-44`}
            placeholder="e.g. project.create"
            value={actionFilter}
            onChange={(event) => setParams({ action: event.target.value })}
          />
          <datalist id="audit-actions">
            {actions.map((action) => (
              <option key={action} value={action} />
            ))}
          </datalist>
          <button type="button" className={BTN} onClick={() => void query.refetch()} disabled={query.isFetching}>
            Refresh
          </button>
        </div>
        <StaleStamp updatedAt={query.dataUpdatedAt} intervalMs={30_000} />
      </div>

      {query.isPending ? (
        <div aria-busy="true" aria-label="Loading audit log" className="space-y-4">
          <RowsSkeleton rows={8} />
          <div className="grid gap-4 lg:grid-cols-2">
            <RowsSkeleton rows={5} />
            <RowsSkeleton rows={5} />
          </div>
        </div>
      ) : query.isError ? (
        <ViewError error={query.error} onRetry={() => void query.refetch()} />
      ) : logs.length === 0 && !hasFilters ? (
        <EmptyState title="No events match." description="Audit events appear here after workspace actions such as sign-in, edits and exports." />
      ) : (
        <>
          {logs.length === 0 ? (
            <FilteredEmpty label="No events match these filters." onClear={clearFilters} />
          ) : (
            <DataTable
              caption="Audit log"
              rows={logs}
              columns={columns}
              rowKey={(row) => row.id}
              state={state}
              onStateChange={(next) =>
                setParams({
                  q: next.query,
                  sort: next.sort ? `${next.sort.id}:${next.sort.dir}` : null,
                  page: next.page > 1 ? next.page : null,
                })
              }
              onRowOpen={(row) => setParams({ item: row.id }, "push")}
              emptyTitle="No events match"
            />
          )}
          {query.hasNextPage && (
            <button type="button" className={BTN} onClick={() => void query.fetchNextPage()} disabled={query.isFetchingNextPage}>
              {query.isFetchingNextPage ? "Loading older events…" : "Load older events"}
            </button>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            <section className={CARD} aria-labelledby="policy-form-heading">
              <h2 id="policy-form-heading" className="text-sm font-medium">
                Session and IP policy
              </h2>
              {policiesQuery.isPending ? (
                <div className="mt-3" aria-busy="true" aria-label="Loading policies">
                  <RowsSkeleton rows={4} />
                </div>
              ) : policiesQuery.isError ? (
                <div className="mt-3">
                  <ViewError error={policiesQuery.error} onRetry={() => void policiesQuery.refetch()} />
                </div>
              ) : (
                <form className="mt-3 space-y-3" onSubmit={submitPolicies}>
                  <label className="block text-sm">
                    Session length (hours)
                    <input
                      className={`${INPUT} mt-1 w-full`}
                      type="number"
                      min="1"
                      max="24"
                      step="1"
                      value={sessionHours}
                      onChange={(event) => setSessionHours(event.target.value)}
                      disabled={!canManage}
                      required
                    />
                  </label>
                  <label className="block text-sm">
                    IP allowlist (one address per line, empty means any)
                    <textarea
                      className="mt-1 min-h-28 w-full rounded-md border border-sw-line bg-transparent p-2 font-mono text-xs disabled:opacity-60"
                      value={ipsText}
                      onChange={(event) => setIpsText(event.target.value)}
                      disabled={!canManage}
                      placeholder="203.0.113.10"
                    />
                  </label>
                  {formErrors.length > 0 && (
                    <ul role="alert" className="space-y-1 font-mono text-xs text-sw-alert">
                      {formErrors.map((message) => (
                        <li key={message}>{message}</li>
                      ))}
                    </ul>
                  )}
                  {policyParts && (
                    <div role="alert" className="rounded-md border border-sw-alert p-3 font-mono text-xs">
                      <p className="text-sw-alert">{policyParts.message}</p>
                      <p className="mt-1 text-sw-muted">
                        Code {policyParts.code}
                        {policyParts.requestId ? ` · Request ID ${policyParts.requestId}` : ""}
                      </p>
                    </div>
                  )}
                  {savePolicies.isSuccess && (
                    <p role="status" className="font-mono text-xs text-sw-accent">
                      Policies saved.
                    </p>
                  )}
                  {canManage ? (
                    <button type="submit" className={BTN_PRIMARY} disabled={savePolicies.isPending}>
                      {savePolicies.isPending ? "Saving…" : "Save policies"}
                    </button>
                  ) : (
                    <p className="font-mono text-xs text-sw-muted">Read-only · changing policies requires member:manage</p>
                  )}
                </form>
              )}
            </section>

            <section className={CARD} aria-labelledby="audit-export-heading">
              <h2 id="audit-export-heading" className="text-sm font-medium">
                Export and retention
              </h2>
              <p className="mt-2 text-sm text-sw-fg2">
                The audit log is append-only: a PostgreSQL trigger rejects UPDATE and DELETE on every row. Exports cover the {logs.length} loaded rows that match the current actor and action filters.
              </p>
              {exportError && (
                <p role="alert" className="mt-2 font-mono text-xs text-sw-alert">
                  {exportError}
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  className={BTN_PRIMARY}
                  disabled={!canExport || logs.length === 0}
                  onClick={exportCsv}
                >
                  <Download className="h-3.5 w-3.5" aria-hidden /> Export CSV
                </button>
              </div>
              {!canExport && <p className="mt-2 font-mono text-xs text-sw-muted">Export requires data:export.</p>}
            </section>
          </div>
        </>
      )}

      <SlideOverDrawer open={selected !== null} title="Audit record" onClose={() => setParams({ item: null })}>
        {selected && (
          <div className="space-y-4">
            <dl className="grid grid-cols-[7rem_1fr] gap-2 text-sm">
              <dt className="text-sw-muted">Record ID</dt>
              <dd className="break-all font-mono text-xs">{selected.id}</dd>
              <dt className="text-sw-muted">Time</dt>
              <dd className="font-mono text-xs">{new Date(selected.createdAt).toUTCString()}</dd>
              <dt className="text-sw-muted">Actor</dt>
              <dd className="break-all font-mono text-xs">{selected.actorId}</dd>
              <dt className="text-sw-muted">Action</dt>
              <dd className="font-mono text-xs">{selected.action}</dd>
              <dt className="text-sw-muted">Target</dt>
              <dd className="break-all font-mono text-xs">{selected.target}</dd>
              <dt className="text-sw-muted">IP</dt>
              <dd className="font-mono text-xs">{selected.ip}</dd>
            </dl>
            <div>
              <h3 className="text-xs uppercase tracking-wide text-sw-muted">Stored diff</h3>
              <pre className="mt-2 overflow-x-auto rounded-md border border-sw-line bg-sw-surface p-3 font-mono text-xs">
                {JSON.stringify(selected.diff ?? {}, null, 2)}
              </pre>
            </div>
            <p className="rounded-md border border-sw-line p-3 text-xs text-sw-fg2">
              Append-only record. The database trigger forbid_audit_mutation() blocks edits and deletes, so no before/after rewrite exists.
            </p>
          </div>
        )}
      </SlideOverDrawer>
    </div>
  );
}

export function AuditView() {
  return (
    <Suspense
      fallback={
        <div aria-busy="true" aria-label="Loading audit log" className="space-y-4">
          <RowsSkeleton rows={8} />
          <div className="grid gap-4 lg:grid-cols-2">
            <RowsSkeleton rows={5} />
            <RowsSkeleton rows={5} />
          </div>
        </div>
      }
    >
      <Body />
    </Suspense>
  );
}
