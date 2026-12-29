"use client";
import React, { Suspense, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { MetricCard } from "@/components/ui/MetricCard";
import { SlideOverDrawer } from "@/components/ui/SlideOverDrawer";
import { api } from "@/lib/apiClient";
import { keys } from "@/lib/queryKeys";
import { useRoleGate } from "@/hooks/useRoleGate";
import { useTabQuerySync } from "@/hooks/useTabQuerySync";
import {
  BTN, BTN_PRIMARY, CARD, CardsSkeleton, INPUT, RowsSkeleton, StaleStamp, ViewError, errorParts,
} from "./viewState";

interface Budgets { appJsKb: number; landingJsKb: number; mediaMb: number; lcpMs: number; cls: number }
interface ReportDto {
  id: string;
  commit: string;
  route: string;
  firstLoadKb: number;
  mediaMb: number;
  lcpMs: number;
  cls: number;
  createdAt: string;
}
interface BudgetData { budgets: Budgets; reports: ReportDto[] }

const FALLBACK: Budgets = { appJsKb: 220, landingJsKb: 450, mediaMb: 4, lcpMs: 2500, cls: 0.1 };

function pickBudgets(raw: unknown): Budgets {
  const record = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const num = (key: keyof Budgets) => (typeof record[key] === "number" && Number.isFinite(record[key]) ? (record[key] as number) : FALLBACK[key]);
  return { appJsKb: num("appJsKb"), landingJsKb: num("landingJsKb"), mediaMb: num("mediaMb"), lcpMs: num("lcpMs"), cls: num("cls") };
}

function routeLimit(route: string, budgets: Budgets): number | null {
  if (route.startsWith("/app")) return budgets.appJsKb;
  if (route === "/") return budgets.landingJsKb;
  return null;
}

function overLimit(report: ReportDto, budgets: Budgets): boolean {
  const jsLimit = routeLimit(report.route, budgets);
  if (jsLimit !== null && report.firstLoadKb > jsLimit) return true;
  if (report.route === "/" && report.mediaMb > budgets.mediaMb) return true;
  return report.lcpMs > budgets.lcpMs || report.cls > budgets.cls;
}

function Body() {
  const { get, setParams } = useTabQuerySync();
  const { can } = useRoleGate();
  const canWrite = can("config:write");
  const client = useQueryClient();
  const commitParam = get("commit");
  const [editOpen, setEditOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [form, setForm] = useState<Record<keyof Budgets, string>>({
    appJsKb: "", landingJsKb: "", mediaMb: "", lcpMs: "", cls: "",
  });

  const query = useQuery({
    queryKey: keys.budget,
    queryFn: ({ signal }) => api<BudgetData>("media/budget", { signal }),
    refetchInterval: 60_000,
  });
  const data = query.data?.data;
  const budgets = pickBudgets(data?.budgets);
  const reports = data?.reports ?? [];

  const commits = Array.from(new Set(reports.map((report) => report.commit)));
  const commit = commitParam && commits.includes(commitParam) ? commitParam : commits[0] ?? null;
  const latestByRoute = new Map<string, ReportDto>();
  for (const report of reports) {
    if (report.commit === commit && !latestByRoute.has(report.route)) latestByRoute.set(report.route, report);
  }
  const routeRows = Array.from(latestByRoute.values()).sort((a, b) => a.route.localeCompare(b.route));

  useEffect(() => {
    save.reset();
    setForm({
      appJsKb: String(budgets.appJsKb),
      landingJsKb: String(budgets.landingJsKb),
      mediaMb: String(budgets.mediaMb),
      lcpMs: String(budgets.lcpMs),
      cls: String(budgets.cls),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editOpen]);

  const save = useMutation({
    mutationFn: (body: Budgets) => api<null>("media/budget", { method: "PATCH", json: body }),
    onSuccess: () => {
      setEditOpen(false);
      void client.invalidateQueries({ queryKey: keys.budget });
    },
  });

  if (query.isPending) {
    return (
      <div aria-busy="true" aria-label="Loading budgets" className="space-y-4">
        <CardsSkeleton count={4} />
        <RowsSkeleton rows={6} />
      </div>
    );
  }
  if (query.isError) return <ViewError error={query.error} onRetry={() => void query.refetch()} />;

  if (reports.length === 0) {
    return (
      <div className="space-y-4">
        <EmptyState
          title="No CI report received."
          description="Send a signed report from CI to the budget webhook to audit bundle, media, LCP and CLS."
          action={
            <button
              type="button"
              className={BTN_PRIMARY}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(`${window.location.origin}/api/webhooks/budget`);
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 1500);
                } catch {
                  setCopied(false);
                }
              }}
            >
              <Copy className="h-3.5 w-3.5" aria-hidden /> {copied ? "Copied webhook URL" : "Copy webhook URL"}
            </button>
          }
        />
        {copied && (
          <p role="status" className="break-all font-mono text-xs text-sw-muted">
            {typeof window !== "undefined" ? `${window.location.origin}/api/webhooks/budget` : "/api/webhooks/budget"}
          </p>
        )}
        <StaleStamp updatedAt={query.dataUpdatedAt} intervalMs={60_000} />
      </div>
    );
  }

  const appReports = routeRows.filter((report) => report.route.startsWith("/app"));
  const landingReports = routeRows.filter((report) => report.route === "/");
  const worstApp = appReports.length ? Math.max(...appReports.map((report) => report.firstLoadKb)) : null;
  const worstLanding = landingReports.length ? Math.max(...landingReports.map((report) => report.firstLoadKb)) : null;
  const worstMedia = landingReports.length ? Math.max(...landingReports.map((report) => report.mediaMb)) : null;
  const worstLcp = routeRows.length ? Math.max(...routeRows.map((report) => report.lcpMs)) : null;
  const worstCls = routeRows.length ? Math.max(...routeRows.map((report) => report.cls)) : null;

  const trend = commits
    .map((name) => {
      const rows = reports.filter((report) => report.commit === name);
      const createdAt = rows.reduce((latest, row) => (row.createdAt > latest ? row.createdAt : latest), rows[0]?.createdAt ?? "");
      const lcp = Math.max(...rows.map((row) => row.lcpMs));
      const app = rows.filter((row) => row.route.startsWith("/app")).map((row) => row.firstLoadKb);
      return { commit: name, createdAt, lcp, worstAppKb: app.length ? Math.max(...app) : null };
    })
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const trendMax = Math.max(budgets.lcpMs, ...trend.map((point) => point.lcp));

  const saveParts = save.error ? errorParts(save.error) : null;
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const next: Budgets = {
      appJsKb: Number(form.appJsKb),
      landingJsKb: Number(form.landingJsKb),
      mediaMb: Number(form.mediaMb),
      lcpMs: Number(form.lcpMs),
      cls: Number(form.cls),
    };
    if (Object.values(next).some((value) => !Number.isFinite(value) || value <= 0) || !Number.isInteger(next.lcpMs)) return;
    save.mutate(next);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs uppercase tracking-wide text-sw-muted" htmlFor="budget-commit">
            Commit
          </label>
          <select
            id="budget-commit"
            className={`${INPUT} max-w-xs font-mono text-xs`}
            value={commit ?? ""}
            onChange={(event) => setParams({ commit: event.target.value === commits[0] ? null : event.target.value })}
          >
            {commits.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          {canWrite ? (
            <button type="button" className={BTN} onClick={() => setEditOpen(true)}>
              Edit budgets
            </button>
          ) : (
            <span className="font-mono text-xs text-sw-muted">Budgets are read-only · requires config:write</span>
          )}
        </div>
        <StaleStamp updatedAt={query.dataUpdatedAt} intervalMs={60_000} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="/app/* first-load JS (kB)" value={worstApp === null ? "—" : `${worstApp.toFixed(1)} / ${budgets.appJsKb}`} />
        <MetricCard label="/ first-load JS (kB)" value={worstLanding === null ? "—" : `${worstLanding.toFixed(1)} / ${budgets.landingJsKb}`} />
        <MetricCard label="/ initial media (MB)" value={worstMedia === null ? "—" : `${worstMedia.toFixed(2)} / ${budgets.mediaMb}`} />
        <MetricCard
          label="LCP (ms) / CLS"
          value={worstLcp === null ? "—" : `${worstLcp} / ${budgets.lcpMs} · ${(worstCls ?? 0).toFixed(2)} / ${budgets.cls}`}
        />
      </div>

      <section className={CARD} aria-labelledby="route-budget-heading">
        <h2 id="route-budget-heading" className="text-sm font-medium">
          Route budgets for commit <span className="font-mono text-xs">{commit}</span>
        </h2>
        <div className="mt-3 overflow-x-auto rounded-lg border border-sw-line">
          <table className="w-full text-sm">
            <caption className="sr-only">Route budget table</caption>
            <thead className="bg-sw-surface text-xs uppercase text-sw-muted">
              <tr>
                <th scope="col" className="px-3 py-2 text-left">Route</th>
                <th scope="col" className="px-3 py-2 text-right">First load (kB)</th>
                <th scope="col" className="px-3 py-2 text-right">JS limit (kB)</th>
                <th scope="col" className="px-3 py-2 text-right">Media (MB)</th>
                <th scope="col" className="px-3 py-2 text-right">LCP (ms)</th>
                <th scope="col" className="px-3 py-2 text-right">CLS</th>
                <th scope="col" className="px-3 py-2 text-left">Status</th>
              </tr>
            </thead>
            <tbody>
              {routeRows.map((report) => {
                const limit = routeLimit(report.route, budgets);
                const over = overLimit(report, budgets);
                return (
                  <tr key={report.id} className="border-t border-sw-line">
                    <td className="px-3 py-2 font-mono text-xs">{report.route}</td>
                    <td className="px-3 py-2 text-right font-mono">{report.firstLoadKb.toFixed(1)}</td>
                    <td className="px-3 py-2 text-right font-mono">{limit ?? "—"}</td>
                    <td className="px-3 py-2 text-right font-mono">{report.mediaMb.toFixed(2)}</td>
                    <td className="px-3 py-2 text-right font-mono">{report.lcpMs}</td>
                    <td className="px-3 py-2 text-right font-mono">{report.cls.toFixed(2)}</td>
                    <td className={`px-3 py-2 font-mono text-xs ${over ? "text-sw-alert" : "text-sw-accent"}`}>{over ? "over budget" : "within budget"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className={CARD} aria-labelledby="trend-chart-heading">
        <h2 id="trend-chart-heading" className="text-sm font-medium">
          LCP trend by commit
        </h2>
        <p className="mt-1 text-xs text-sw-fg2">
          Worst LCP per commit against the {budgets.lcpMs} ms limit. The limit line sits at {((budgets.lcpMs / trendMax) * 100).toFixed(1)}% of the chart height.
        </p>
        <div className="relative mt-4 h-40" role="img" aria-label="Bar chart of worst LCP per commit">
          <div className="absolute inset-x-0 h-px bg-sw-alert" style={{ bottom: `${(budgets.lcpMs / trendMax) * 100}%` }} aria-hidden />
          <div className="flex h-full items-end gap-2">
            {trend.map((point) => (
              <div key={point.commit} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${point.commit}: ${point.lcp} ms`}>
                <span className="font-mono text-[10px] text-sw-muted">{point.lcp}</span>
                <div
                  className={`w-full rounded-t ${point.lcp > budgets.lcpMs ? "bg-sw-alert" : "bg-sw-accent"}`}
                  style={{ height: `${Math.max(2, (point.lcp / trendMax) * 100)}%` }}
                />
              </div>
            ))}
          </div>
        </div>
        <div className="mt-2 flex flex-wrap justify-between gap-2 font-mono text-[10px] text-sw-muted">
          {trend.map((point) => (
            <span key={point.commit} className="truncate">
              {point.commit.slice(0, 12)}
            </span>
          ))}
        </div>
      </section>

      <SlideOverDrawer open={editOpen} title="Edit budgets" onClose={() => setEditOpen(false)}>
        <form className="space-y-3" onSubmit={submit}>
          {(
            [
              ["appJsKb", "/app/* first-load JS (kB)"],
              ["landingJsKb", "/ first-load JS (kB)"],
              ["mediaMb", "/ initial media (MB)"],
              ["lcpMs", "LCP limit (ms)"],
              ["cls", "CLS limit"],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="block text-sm">
              {label}
              <input
                className={`${INPUT} mt-1 w-full`}
                type="number"
                min="1"
                step="any"
                value={form[key]}
                onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))}
                required
              />
            </label>
          ))}
          {saveParts && (
            <div role="alert" className="rounded-md border border-sw-alert p-3 font-mono text-xs">
              <p className="text-sw-alert">{saveParts.message}</p>
              <p className="mt-1 text-sw-muted">
                Code {saveParts.code}
                {saveParts.requestId ? ` · Request ID ${saveParts.requestId}` : ""}
              </p>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={BTN_PRIMARY} disabled={save.isPending}>
              {save.isPending ? "Saving…" : "Save budgets"}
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

export function BudgetView() {
  return (
    <Suspense
      fallback={
        <div aria-busy="true" aria-label="Loading budgets" className="space-y-4">
          <CardsSkeleton count={4} />
          <RowsSkeleton rows={6} />
        </div>
      }
    >
      <Body />
    </Suspense>
  );
}
