"use client";
import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, RefreshCw, Trash2 } from "lucide-react";
import { DataTable, type Column, type TableState } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/EmptyState";
import { MetricCard } from "@/components/ui/MetricCard";
import { SlideOverDrawer } from "@/components/ui/SlideOverDrawer";
import { api } from "@/lib/apiClient";
import { keys } from "@/lib/queryKeys";
import { useRoleGate } from "@/hooks/useRoleGate";
import { useTabQuerySync } from "@/hooks/useTabQuerySync";
import {
  BTN, BTN_DANGER, BTN_PRIMARY, CARD, CardsSkeleton, FilteredEmpty, INPUT, RowsSkeleton,
  StaleStamp, ViewError, errorParts,
} from "./viewState";

type AlertStatus = "open" | "acknowledged" | "snoozed" | "resolved";

interface AlertDto {
  id: string;
  ruleId: string | null;
  title: string;
  severity: "critical" | "warning" | string;
  status: AlertStatus;
  assigneeId: string | null;
  openedAt: string;
  slaDueAt: string;
  snoozedTo: string | null;
}

interface RuleDto {
  id: string;
  name: string;
  metric: string;
  threshold: number;
  severity: string;
  slaMinutes: number;
}

interface AlertsData { alerts: AlertDto[]; rules: RuleDto[] }

const METRICS = ["bounce_rate", "speed_to_lead_min", "spend_usd", "run_failure_rate"] as const;

function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.round(ms / 1000));
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const minutes = Math.floor(totalSeconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours}h ${minutes % 60}m`;
  return `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

function Body() {
  const { get, setParams } = useTabQuerySync();
  const { can } = useRoleGate();
  const canWrite = can("config:write");
  const client = useQueryClient();
  const severity = get("severity") ?? "all";
  const selectedId = get("item");
  const [now, setNow] = useState(0);
  const [ruleOpen, setRuleOpen] = useState(false);
  const [ruleName, setRuleName] = useState("");
  const [ruleMetric, setRuleMetric] = useState<string>("bounce_rate");
  const [ruleThreshold, setRuleThreshold] = useState("0.03");
  const [ruleSeverity, setRuleSeverity] = useState("critical");
  const [ruleSla, setRuleSla] = useState("5");
  const [assignee, setAssignee] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = window.setInterval(tick, 30_000);
    return () => window.clearInterval(id);
  }, []);

  const query = useQuery({
    queryKey: keys.alerts,
    queryFn: ({ signal }) => api<AlertsData>("alerts", { signal }),
    refetchInterval: 60_000,
  });
  const data = query.data?.data;

  const invalidate = () => {
    void client.invalidateQueries({ queryKey: keys.alerts });
    void client.invalidateQueries({ queryKey: ["overview"] });
  };

  const patchAlert = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Record<string, unknown> }) =>
      api<null>(`alerts/${id}`, { method: "PATCH", json: body }),
    onSuccess: invalidate,
  });
  const createRule = useMutation({
    mutationFn: (body: { name: string; metric: string; threshold: number; severity: string; slaMinutes: number }) =>
      api<RuleDto>("alerts", { method: "POST", json: body }),
    onSuccess: () => {
      setRuleOpen(false);
      setRuleName("");
      setFormError(null);
      invalidate();
    },
  });
  const deleteRule = useMutation({
    mutationFn: (id: string) => api<null>(`alerts/${id}`, { method: "DELETE" }),
    onSuccess: invalidate,
  });

  const alerts = useMemo(() => data?.alerts ?? [], [data]);
  const rules = useMemo(() => data?.rules ?? [], [data]);
  const nowMs = now || Date.now();
  const selected = alerts.find((alert) => alert.id === selectedId) ?? null;

  useEffect(() => {
    setAssignee(selected?.assigneeId ?? "");
    patchAlert.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  const bySeverity = useMemo(
    () => (severity === "all" ? alerts : alerts.filter((alert) => alert.severity === severity)),
    [alerts, severity],
  );

  const columns = useMemo<Column<AlertDto>[]>(
    () => [
      { id: "title", header: "Alert", accessor: (row) => row.title, sortable: true },
      {
        id: "severity",
        header: "Severity",
        accessor: (row) => row.severity,
        sortable: true,
        cell: (row) => (
          <span className={`font-mono text-xs ${row.severity === "critical" ? "text-sw-alert" : "text-sw-amber"}`}>{row.severity}</span>
        ),
      },
      { id: "status", header: "Status", accessor: (row) => row.status, sortable: true },
      {
        id: "slaDueAt",
        header: "SLA",
        accessor: (row) => row.slaDueAt,
        sortable: true,
        cell: (row) => {
          const remaining = new Date(row.slaDueAt).getTime() - nowMs;
          if (row.status === "resolved") return <span className="font-mono text-xs text-sw-muted">Resolved</span>;
          if (remaining < 0) return <span className="font-mono text-xs text-sw-alert">Breached {formatDuration(-remaining)} ago</span>;
          return (
            <span className={`font-mono text-xs ${remaining < 300_000 ? "text-sw-amber" : "text-sw-muted"}`}>in {formatDuration(remaining)}</span>
          );
        },
      },
      {
        id: "openedAt",
        header: "Opened",
        accessor: (row) => row.openedAt,
        sortable: true,
        cell: (row) => <span className="font-mono text-xs">{new Date(row.openedAt).toLocaleString()}</span>,
      },
      { id: "assigneeId", header: "Assignee", accessor: (row) => row.assigneeId ?? "—" },
    ],
    [nowMs],
  );

  const [sortId, sortDir] = (get("sort") ?? "").split(":");
  const state: TableState = {
    query: get("q") ?? "",
    sort: sortId ? { id: sortId, dir: sortDir === "desc" ? "desc" : "asc" } : null,
    page: Number(get("page")) || 1,
  };

  const critical = alerts.filter((alert) => alert.severity === "critical").length;
  const warning = alerts.filter((alert) => alert.severity === "warning").length;
  const breached = alerts.filter((alert) => alert.status !== "resolved" && new Date(alert.slaDueAt).getTime() < nowMs).length;

  const submitRule = (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    const threshold = Number(ruleThreshold);
    const slaMinutes = Number(ruleSla);
    if (!ruleName.trim()) return setFormError("Name is required.");
    if (!Number.isFinite(threshold) || threshold < 0) return setFormError("Threshold must be zero or greater.");
    if (!Number.isInteger(slaMinutes) || slaMinutes < 1 || slaMinutes > 10080) return setFormError("SLA minutes must be an integer from 1 to 10080.");
    createRule.mutate({ name: ruleName.trim(), metric: ruleMetric, threshold, severity: ruleSeverity, slaMinutes });
  };

  const applyAlertAction = (body: Record<string, unknown>) => {
    if (!selected) return;
    patchAlert.mutate({ id: selected.id, body });
  };

  const patchError = patchAlert.error ? errorParts(patchAlert.error) : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs uppercase tracking-wide text-sw-muted" htmlFor="alert-severity">
            Severity
          </label>
          <select
            id="alert-severity"
            className={INPUT}
            value={severity}
            onChange={(event) => setParams({ severity: event.target.value === "all" ? null : event.target.value })}
          >
            <option value="all">All</option>
            <option value="critical">Critical</option>
            <option value="warning">Warning</option>
          </select>
          <button type="button" className={BTN} onClick={() => void query.refetch()} disabled={query.isFetching}>
            <RefreshCw className={`h-3.5 w-3.5 ${query.isFetching ? "animate-spin motion-reduce:animate-none" : ""}`} aria-hidden />
            Refresh
          </button>
          {canWrite ? (
            <button type="button" className={BTN_PRIMARY} onClick={() => setRuleOpen(true)}>
              <Plus className="h-3.5 w-3.5" aria-hidden /> New rule
            </button>
          ) : (
            <span className="font-mono text-xs text-sw-muted">Read-only · requires config:write</span>
          )}
        </div>
        <StaleStamp updatedAt={query.dataUpdatedAt} intervalMs={60_000} />
      </div>

      {query.isPending ? (
        <div aria-busy="true" aria-label="Loading alerts" className="space-y-4">
          <CardsSkeleton count={3} />
          <RowsSkeleton rows={6} />
        </div>
      ) : query.isError ? (
        <ViewError error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <MetricCard label="Critical" value={String(critical)} goodWhen="down" />
            <MetricCard label="Warning" value={String(warning)} goodWhen="down" />
            <MetricCard label="SLA breached" value={String(breached)} goodWhen="down" />
          </div>

          {alerts.length === 0 ? (
            <EmptyState
              title="All SLAs are inside target."
              description="No open alerts. Create a rule to watch a KPI threshold."
              action={
                canWrite ? (
                  <button type="button" className={BTN_PRIMARY} onClick={() => setRuleOpen(true)}>
                    Create rule
                  </button>
                ) : undefined
              }
            />
          ) : bySeverity.length === 0 ? (
            <FilteredEmpty label="No alerts match this severity." onClear={() => setParams({ severity: null, q: null })} />
          ) : (
            <DataTable
              caption="KPI and SLA alerts"
              rows={bySeverity}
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
              emptyTitle="No alerts match"
            />
          )}

          <section className={`${CARD}`} aria-labelledby="rules-heading">
            <h2 id="rules-heading" className="text-sm font-medium">
              Alert rules
            </h2>
            {rules.length === 0 ? (
              <p className="mt-2 text-sm text-sw-fg2">No alert rules are configured.</p>
            ) : (
              <ul className="mt-3 divide-y divide-sw-line text-sm">
                {rules.map((rule) => (
                  <li key={rule.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span className="min-w-0">
                      <span className="font-medium">{rule.name}</span>{" "}
                      <span className="font-mono text-xs text-sw-muted">
                        {rule.metric} {rule.severity === "critical" ? ">" : ">="} {rule.threshold} · {rule.slaMinutes}m SLA · {rule.severity}
                      </span>
                    </span>
                    {canWrite && (
                      <button
                        type="button"
                        className={BTN_DANGER}
                        onClick={() => deleteRule.mutate(rule.id)}
                        disabled={deleteRule.isPending}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {deleteRule.error && (
              <p role="alert" className="mt-2 font-mono text-xs text-sw-alert">
                {errorParts(deleteRule.error).message} ({errorParts(deleteRule.error).code})
              </p>
            )}
          </section>
        </>
      )}

      <SlideOverDrawer open={selected !== null} title={selected?.title ?? ""} onClose={() => setParams({ item: null })}>
        {selected && (
          <div className="space-y-4">
            <dl className="grid grid-cols-[7rem_1fr] gap-2 text-sm">
              <dt className="text-sw-muted">Severity</dt>
              <dd className="font-mono">{selected.severity}</dd>
              <dt className="text-sw-muted">Status</dt>
              <dd className="font-mono">{selected.status}</dd>
              <dt className="text-sw-muted">Opened</dt>
              <dd className="font-mono text-xs">{new Date(selected.openedAt).toUTCString()}</dd>
              <dt className="text-sw-muted">SLA due</dt>
              <dd className="font-mono text-xs">{new Date(selected.slaDueAt).toUTCString()}</dd>
              <dt className="text-sw-muted">Snoozed to</dt>
              <dd className="font-mono text-xs">{selected.snoozedTo ? new Date(selected.snoozedTo).toUTCString() : "—"}</dd>
            </dl>
            {canWrite ? (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={BTN} onClick={() => applyAlertAction({ status: "acknowledged" })} disabled={patchAlert.isPending || selected.status === "resolved"}>
                    Acknowledge
                  </button>
                  <button
                    type="button"
                    className={BTN}
                    onClick={() => applyAlertAction({ status: "snoozed", snoozedTo: new Date(Date.now() + 15 * 60_000).toISOString() })}
                    disabled={patchAlert.isPending || selected.status === "resolved"}
                  >
                    Snooze 15m
                  </button>
                  <button type="button" className={BTN_PRIMARY} onClick={() => applyAlertAction({ status: "resolved" })} disabled={patchAlert.isPending || selected.status === "resolved"}>
                    Resolve
                  </button>
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  <label className="text-xs text-sw-muted">
                    Assignee
                    <input className={`${INPUT} mt-1 block`} value={assignee} onChange={(event) => setAssignee(event.target.value)} placeholder="Member ID" />
                  </label>
                  <button
                    type="button"
                    className={BTN}
                    onClick={() => applyAlertAction({ assigneeId: assignee.trim() ? assignee.trim() : null })}
                    disabled={patchAlert.isPending}
                  >
                    Save assignee
                  </button>
                </div>
                {patchError && (
                  <p role="alert" className="font-mono text-xs text-sw-alert">
                    {patchError.message} · Code {patchError.code}
                    {patchError.requestId ? ` · Request ID ${patchError.requestId}` : ""}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-sm text-sw-muted">Read-only. Alert actions require the config:write permission.</p>
            )}
          </div>
        )}
      </SlideOverDrawer>

      <SlideOverDrawer open={ruleOpen} title="Create alert rule" onClose={() => setRuleOpen(false)}>
        <form className="space-y-3" onSubmit={submitRule}>
          <label className="block text-sm">
            Name
            <input className={`${INPUT} mt-1 w-full`} value={ruleName} onChange={(event) => setRuleName(event.target.value)} required maxLength={100} />
          </label>
          <label className="block text-sm">
            Metric
            <select className={`${INPUT} mt-1 w-full`} value={ruleMetric} onChange={(event) => setRuleMetric(event.target.value)}>
              {METRICS.map((metric) => (
                <option key={metric} value={metric}>
                  {metric}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            Threshold
            <input className={`${INPUT} mt-1 w-full`} type="number" step="any" min="0" value={ruleThreshold} onChange={(event) => setRuleThreshold(event.target.value)} required />
          </label>
          <label className="block text-sm">
            Severity
            <select className={`${INPUT} mt-1 w-full`} value={ruleSeverity} onChange={(event) => setRuleSeverity(event.target.value)}>
              <option value="critical">critical</option>
              <option value="warning">warning</option>
            </select>
          </label>
          <label className="block text-sm">
            SLA minutes
            <input className={`${INPUT} mt-1 w-full`} type="number" min="1" max="10080" step="1" value={ruleSla} onChange={(event) => setRuleSla(event.target.value)} required />
          </label>
          {formError && <p role="alert" className="font-mono text-xs text-sw-alert">{formError}</p>}
          {createRule.error && (
            <p role="alert" className="font-mono text-xs text-sw-alert">
              {errorParts(createRule.error).message} · Code {errorParts(createRule.error).code}
              {errorParts(createRule.error).requestId ? ` · Request ID ${errorParts(createRule.error).requestId}` : ""}
            </p>
          )}
          <button type="submit" className={BTN_PRIMARY} disabled={createRule.isPending}>
            {createRule.isPending ? "Saving…" : "Create rule"}
          </button>
        </form>
      </SlideOverDrawer>
    </div>
  );
}

export function AlertsView() {
  return (
    <Suspense fallback={<ViewSkeletonFallback />}>
      <Body />
    </Suspense>
  );
}

function ViewSkeletonFallback() {
  return (
    <div aria-busy="true" aria-label="Loading alerts" className="space-y-4">
      <CardsSkeleton count={3} />
      <RowsSkeleton rows={6} />
    </div>
  );
}
