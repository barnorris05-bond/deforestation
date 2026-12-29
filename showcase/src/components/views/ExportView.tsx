"use client";
import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { api } from "@/lib/apiClient";
import { keys } from "@/lib/queryKeys";
import { useTabQuerySync } from "@/hooks/useTabQuerySync";
import {
  BTN, BTN_PRIMARY, CARD, CardsSkeleton, INPUT, RowsSkeleton, StaleStamp, ViewError, errorParts,
} from "./viewState";

const COLUMNS: Record<Dataset, readonly string[]> = {
  signals: ["account", "type", "tier", "signalDate", "sourceUrl", "icpReason"],
  runs: ["skillSlug", "status", "costUsd", "createdAt", "finishedAt"],
};
type Dataset = "signals" | "runs";
type Format = "csv" | "parquet" | "duckdb";
const DATASETS: Dataset[] = ["signals", "runs"];
const FORMATS: Format[] = ["csv", "parquet", "duckdb"];

interface ExportJob {
  id: string;
  dataset: Dataset;
  format: Format;
  rows: number;
  createdAt: string;
  expiresAt: string;
}

function Body() {
  const { get, setParams } = useTabQuerySync();
  const client = useQueryClient();
  const datasetParam = get("dataset");
  const dataset: Dataset = datasetParam === "runs" ? "runs" : "signals";
  const formatParam = get("format");
  const format: Format = FORMATS.includes(formatParam as Format) ? (formatParam as Format) : "csv";
  const [columns, setColumns] = useState<string[]>([...COLUMNS[dataset]]);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const datasetRef = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    setColumns([...COLUMNS[dataset]]);
    create.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataset]);

  const jobsQuery = useQuery({
    queryKey: keys.exports,
    queryFn: ({ signal }) => api<ExportJob[]>("exports", { signal }),
  });
  const jobs = jobsQuery.data?.data ?? [];

  const previewQuery = useQuery({
    queryKey: ["exports", "preview", dataset],
    queryFn: ({ signal }) => api<Record<string, unknown>[]>(`${dataset}?limit=50`, { signal }),
  });
  const previewRows = previewQuery.data?.data ?? [];
  const previewColumns = useMemo(() => columns.filter((column) => COLUMNS[dataset].includes(column)), [columns, dataset]);

  const create = useMutation({
    mutationFn: (body: { dataset: Dataset; format: Format; columns: string[] }) =>
      api<ExportJob>("exports", { method: "POST", json: body }),
    onSuccess: () => void client.invalidateQueries({ queryKey: keys.exports }),
  });

  const toggleColumn = (column: string) =>
    setColumns((current) => (current.includes(column) ? current.filter((value) => value !== column) : [...current, column]));

  const download = async (job: ExportJob) => {
    setDownloadError(null);
    const res = await fetch(`/api/exports/${job.id}`);
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { error?: { code?: string; message?: string; requestId?: string } } | null;
      setDownloadError(
        `${body?.error?.message ?? "Download failed"} · Code ${body?.error?.code ?? res.status}${body?.error?.requestId ? ` · Request ID ${body.error.requestId}` : ""}`,
      );
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${job.dataset}.${job.format}`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const parts = create.error ? errorParts(create.error) : null;
  const now = Date.now();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-sw-fg2">
          CSV cells that start with = + - @ are prefixed with an apostrophe to block formula injection.
        </p>
        <StaleStamp updatedAt={jobsQuery.dataUpdatedAt} intervalMs={30_000} />
      </div>

      {jobsQuery.isPending ? (
        <div aria-busy="true" aria-label="Loading exports" className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-4"><CardsSkeleton count={1} /><RowsSkeleton rows={5} /></div>
          <div className="lg:col-span-8"><RowsSkeleton rows={10} /></div>
        </div>
      ) : jobsQuery.isError ? (
        <ViewError error={jobsQuery.error} onRetry={() => void jobsQuery.refetch()} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-12">
          <section className={`${CARD} space-y-4 lg:col-span-4`} aria-labelledby="export-form-heading">
            <h2 id="export-form-heading" className="text-sm font-medium">
              Build export
            </h2>
            <label className="block text-sm">
              Dataset
              <select
                ref={datasetRef}
                className={`${INPUT} mt-1 w-full`}
                value={dataset}
                onChange={(event) => setParams({ dataset: event.target.value === "signals" ? null : event.target.value })}
              >
                {DATASETS.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>
            <fieldset>
              <legend className="text-sm">Columns</legend>
              <div className="mt-2 space-y-1.5">
                {COLUMNS[dataset].map((column) => (
                  <label key={column} className="flex items-center gap-2 font-mono text-xs">
                    <input type="checkbox" checked={columns.includes(column)} onChange={() => toggleColumn(column)} />
                    {column}
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="text-sm">Format</legend>
              <div className="mt-2 flex flex-wrap gap-3">
                {FORMATS.map((value) => (
                  <label key={value} className="flex items-center gap-1.5 font-mono text-xs">
                    <input
                      type="radio"
                      name="export-format"
                      value={value}
                      checked={format === value}
                      onChange={() => setParams({ format: value === "csv" ? null : value })}
                    />
                    {value}
                  </label>
                ))}
              </div>
            </fieldset>
            {parts && (
              <div role="alert" data-testid="export-error" className="rounded-md border border-sw-alert p-3 font-mono text-xs">
                <p className="text-sw-alert">{parts.message}</p>
                <p className="mt-1 text-sw-muted">
                  Code {parts.code}
                  {parts.requestId ? ` · Request ID ${parts.requestId}` : ""}
                </p>
              </div>
            )}
            {create.isSuccess && create.data?.data && (
              <p role="status" className="font-mono text-xs text-sw-accent">
                Export ready: {create.data.data.rows} rows as {create.data.data.format}.
              </p>
            )}
            <button
              type="button"
              className={BTN_PRIMARY}
              disabled={create.isPending || previewColumns.length === 0}
              onClick={() => create.mutate({ dataset, format, columns: previewColumns })}
            >
              {create.isPending ? "Building…" : "Build export"}
            </button>
          </section>

          <div className="space-y-4 lg:col-span-8">
            <section className={CARD} aria-labelledby="preview-heading">
              <h2 id="preview-heading" className="text-sm font-medium">
                Preview (first 50 rows)
              </h2>
              {previewQuery.isPending ? (
                <div className="mt-3" aria-busy="true" aria-label="Loading preview">
                  <RowsSkeleton rows={6} />
                </div>
              ) : previewQuery.isError ? (
                <div className="mt-3">
                  <ViewError error={previewQuery.error} onRetry={() => void previewQuery.refetch()} />
                </div>
              ) : previewRows.length === 0 ? (
                <p className="mt-3 text-sm text-sw-fg2">No rows in this dataset yet.</p>
              ) : (
                <div className="mt-3 max-h-72 overflow-auto rounded-lg border border-sw-line">
                  <table className="w-full text-xs">
                    <caption className="sr-only">Export preview</caption>
                    <thead className="sticky top-0 bg-sw-surface text-left uppercase text-sw-muted">
                      <tr>
                        {previewColumns.map((column) => (
                          <th key={column} scope="col" className="px-2 py-2 font-medium">
                            {column}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {previewRows.map((row, index) => (
                        <tr key={index} className="border-t border-sw-line">
                          {previewColumns.map((column) => {
                            const value = row[column];
                            return (
                              <td key={column} className="max-w-[16rem] truncate px-2 py-1.5 font-mono">
                                {value === null || value === undefined ? "—" : typeof value === "object" ? JSON.stringify(value) : String(value)}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className={CARD} aria-labelledby="export-jobs-heading">
              <h2 id="export-jobs-heading" className="text-sm font-medium">
                Export jobs
              </h2>
              {downloadError && (
                <p role="alert" className="mt-2 font-mono text-xs text-sw-alert">
                  {downloadError}
                </p>
              )}
              {jobs.length === 0 ? (
                <div className="mt-3">
                  <EmptyState
                    title="No exports yet."
                    description="Choose a dataset and columns, then build an export."
                    action={
                      <button type="button" className={BTN_PRIMARY} onClick={() => datasetRef.current?.focus()}>
                        Build export
                      </button>
                    }
                  />
                </div>
              ) : (
                <div className="mt-3 overflow-x-auto rounded-lg border border-sw-line">
                  <table className="w-full text-sm">
                    <caption className="sr-only">Export jobs</caption>
                    <thead className="bg-sw-surface text-xs uppercase text-sw-muted">
                      <tr>
                        <th scope="col" className="px-3 py-2 text-left">Dataset</th>
                        <th scope="col" className="px-3 py-2 text-left">Format</th>
                        <th scope="col" className="px-3 py-2 text-right">Rows</th>
                        <th scope="col" className="px-3 py-2 text-left">Status</th>
                        <th scope="col" className="px-3 py-2 text-left">Expires</th>
                        <th scope="col" className="px-3 py-2 text-left">Download</th>
                      </tr>
                    </thead>
                    <tbody>
                      {jobs.map((job) => {
                        const expired = new Date(job.expiresAt).getTime() <= now;
                        return (
                          <tr key={job.id} className="border-t border-sw-line">
                            <td className="px-3 py-2 font-mono text-xs">{job.dataset}</td>
                            <td className="px-3 py-2 font-mono text-xs">{job.format}</td>
                            <td className="px-3 py-2 text-right font-mono">{job.rows}</td>
                            <td className={`px-3 py-2 font-mono text-xs ${expired ? "text-sw-amber" : "text-sw-accent"}`}>
                              {expired ? "expired" : "ready"}
                            </td>
                            <td className="px-3 py-2 font-mono text-xs text-sw-muted">{new Date(job.expiresAt).toLocaleString()}</td>
                            <td className="px-3 py-2">
                              <button type="button" className={BTN} disabled={expired} onClick={() => void download(job)}>
                                <Download className="h-3.5 w-3.5" aria-hidden /> Download
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}

export function ExportView() {
  return (
    <Suspense
      fallback={
        <div aria-busy="true" aria-label="Loading exports" className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-4"><CardsSkeleton count={1} /><RowsSkeleton rows={5} /></div>
          <div className="lg:col-span-8"><RowsSkeleton rows={10} /></div>
        </div>
      }
    >
      <Body />
    </Suspense>
  );
}
