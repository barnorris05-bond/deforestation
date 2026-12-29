"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  Download,
  TriangleAlert,
  X,
} from "lucide-react";
import ConfusionMatrix from "@/components/portal/auditor/ConfusionMatrix";
import ReliabilityDiagram from "@/components/portal/auditor/ReliabilityDiagram";
import ErrorState from "@/components/portal/ErrorState";
import KpiCard from "@/components/portal/KpiCard";
import LoadingState from "@/components/portal/LoadingState";
import SectionHeader from "@/components/portal/SectionHeader";
import StatusBadge from "@/components/portal/StatusBadge";
import { getJson } from "@/lib/apiClient";
import {
  buildAuditReport,
  downloadAuditReport,
  downloadPerClassMetricsCsv,
} from "@/lib/exportAudit";
import { hasPermission } from "@/lib/permissions";
import { usePortalAuth } from "@/state/portalAuth";
import {
  formatNumber,
  formatPercent,
  formatUtcDateTime,
} from "@/lib/portalData";
import {
  describeApiError,
  validateGapSummary,
  validateIntegritySummary,
  validateMetrics,
} from "@/lib/validation";
import type { GapSummary } from "@/types/gapAnalysis";
import type { MetricsSummary } from "@/types/metrics";
import type { IntegritySummary } from "@/types/portal";

type SortKey =
  | "class_name"
  | "precision"
  | "recall"
  | "f1"
  | "iou"
  | "support";
type SortDirection = "asc" | "desc";

const SORT_COLUMNS: ReadonlyArray<{
  key: SortKey;
  label: string;
  numeric: boolean;
}> = [
  { key: "class_name", label: "Class", numeric: false },
  { key: "precision", label: "Precision", numeric: true },
  { key: "recall", label: "Recall", numeric: true },
  { key: "f1", label: "F1", numeric: true },
  { key: "iou", label: "IoU", numeric: true },
  { key: "support", label: "Support", numeric: true },
];

interface ToastMessage {
  tone: "ok" | "warn";
  text: string;
}

export default function AuditorWorkspace() {
  const { session } = usePortalAuth();
  const canExport = hasPermission(session?.roleId, "export_reports");
  const [metrics, setMetrics] = useState<MetricsSummary | null>(null);
  const [gap, setGap] = useState<GapSummary | null>(null);
  const [integrity, setIntegrity] = useState<IntegritySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [metricsError, setMetricsError] = useState<string | null>(null);
  const [gapError, setGapError] = useState<string | null>(null);
  const [integrityError, setIntegrityError] = useState<string | null>(null);

  const [sortKey, setSortKey] = useState<SortKey>("class_name");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const requestIdRef = useRef(0);

  const loadAll = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setMetricsError(null);
    setGapError(null);
    setIntegrityError(null);

    const [metricsResult, gapResult, integrityResult] = await Promise.allSettled([
      getJson("/api/v1/metrics", {
        validate: validateMetrics,
        timeoutMs: 9000,
      }),
      getJson("/api/v1/gap-analysis", {
        validate: validateGapSummary,
        timeoutMs: 9000,
      }),
      getJson("/data/api/integrity_summary.json", {
        validate: validateIntegritySummary,
        timeoutMs: 9000,
      }),
    ]);
    if (requestId !== requestIdRef.current) return;

    if (metricsResult.status === "fulfilled") {
      setMetrics(metricsResult.value);
      setMetricsError(null);
    } else {
      setMetrics(null);
      setMetricsError(describeApiError(metricsResult.reason));
    }

    if (gapResult.status === "fulfilled") {
      setGap(gapResult.value);
      setGapError(null);
    } else {
      setGap(null);
      setGapError(describeApiError(gapResult.reason));
    }

    if (integrityResult.status === "fulfilled") {
      setIntegrity(integrityResult.value);
      setIntegrityError(null);
    } else {
      setIntegrity(null);
      setIntegrityError(describeApiError(integrityResult.reason));
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    void loadAll();
    return () => {
      requestIdRef.current += 1;
    };
  }, [loadAll]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 7000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const sortedClasses = useMemo(() => {
    if (!metrics) return [];
    const rows = [...metrics.per_class];
    const direction = sortDirection === "asc" ? 1 : -1;
    rows.sort((a, b) => {
      if (sortKey === "class_name") {
        return a.class_name.localeCompare(b.class_name) * direction;
      }
      const difference = a[sortKey] - b[sortKey];
      if (difference !== 0) return difference * direction;
      return a.class_name.localeCompare(b.class_name);
    });
    return rows;
  }, [metrics, sortDirection, sortKey]);

  const totalSupport = useMemo(
    () => (metrics ? metrics.per_class.reduce((sum, item) => sum + item.support, 0) : 0),
    [metrics]
  );

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDirection((current) => (current === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(key);
    setSortDirection(key === "class_name" ? "asc" : "desc");
  };

  const ariaSortFor = (
    key: SortKey
  ): "ascending" | "descending" | "none" => {
    if (sortKey !== key) return "none";
    return sortDirection === "asc" ? "ascending" : "descending";
  };

  const ledgerRows: Array<{
    key: string;
    label: string;
    value: string;
    detail: string;
    tone: "ok" | "warn";
  }> = integrity
    ? [
        {
          key: "audit",
          label: "Workspace audit",
          value: `${integrity.workspace_audit.checks_passed}/${integrity.workspace_audit.checks_total} ${integrity.workspace_audit.status}`,
          detail: integrity.workspace_audit.command,
          tone: integrity.workspace_audit.status === "PASS" ? "ok" : "warn",
        },
        {
          key: "pytest",
          label: "Pytest suite",
          value: `${formatNumber(integrity.pytest.passed)} passed · ${formatNumber(integrity.pytest.failed)} failed`,
          detail: integrity.pytest.command,
          tone: integrity.pytest.failed === 0 ? "ok" : "warn",
        },
        {
          key: "splits",
          label: "Split integrity (train / val / test)",
          value: `${formatNumber(integrity.splits.train)} / ${formatNumber(integrity.splits.val)} / ${formatNumber(integrity.splits.test)}`,
          detail: `path overlaps ${integrity.splits.path_overlaps} · MD5 overlaps ${integrity.splits.md5_overlaps} · stratification identical ${
            integrity.splits.stratification_identical ? "yes" : "no"
          }`,
          tone:
            integrity.splits.path_overlaps === 0 &&
            integrity.splits.md5_overlaps === 0 &&
            integrity.splits.stratification_identical
              ? "ok"
              : "warn",
        },
        {
          key: "onnx",
          label: "ONNX parity",
          value: `top-1 ${(integrity.onnx_parity.top1_agreement * 100).toFixed(1)}%`,
          detail: `${integrity.onnx_parity.n_parity_samples} samples · max |Δ| ${integrity.onnx_parity.max_abs_diff.toExponential(2)} · mean |Δ| ${integrity.onnx_parity.mean_abs_diff.toExponential(2)} · tolerance ${integrity.onnx_parity.tolerance.toExponential(1)} · ${integrity.onnx_parity.model_path}`,
          tone:
            integrity.onnx_parity.top1_agreement >= 1 &&
            integrity.onnx_parity.max_abs_diff <=
              integrity.onnx_parity.tolerance
              ? "ok"
              : "warn",
        },
        {
          key: "checkpoint",
          label: "Best checkpoint",
          value: `${formatNumber(integrity.checkpoint.size_bytes)} B`,
          detail: `${integrity.checkpoint.filename} · ${(
            integrity.checkpoint.size_bytes /
            (1024 * 1024)
          ).toFixed(2)} MiB · status ${integrity.checkpoint.status}`,
          tone: integrity.checkpoint.status === "verified" ? "ok" : "warn",
        },
      ]
    : [];

  const handleExport = () => {
    if (!metrics || !canExport) return;
    try {
      const report = buildAuditReport({ metrics, gap, integrity });
      downloadAuditReport(report);
      setToast({
        tone: "ok",
        text: `Audit report v${report.export_version} downloaded for ${report.generated_at.slice(0, 10)}. It includes ${report.limitations.length} documented limitations and ${
          report.gap_analysis.available ? "gap analysis" : "no gap analysis"
        } data.`,
      });
    } catch {
      setToast({
        tone: "warn",
        text: "The audit report could not be generated in this browser. No file was downloaded.",
      });
    }
  };

  const handleExportCsv = () => {
    if (!metrics || !canExport) return;
    try {
      downloadPerClassMetricsCsv(metrics);
      setToast({
        tone: "ok",
        text: `Per-class EuroSAT ${metrics.split} CSV (${metrics.per_class.length} classes) downloaded.`,
      });
    } catch {
      setToast({
        tone: "warn",
        text: "The CSV export could not be generated in this browser.",
      });
    }
  };

  const gapGapValue = gap ? formatPercent(gap.metrics.agreement_rate) : "—";

  return (
    <div className="space-y-5">
      <SectionHeader
        kicker="ML & CALIBRATION AUDITOR // BENCHMARK & QA"
        title="Calibration & Audit Workspace"
        description="Audit the EuroSAT test confusion matrix, temperature-scaling evidence, per-class metrics, the gap benchmark and the local integrity snapshot. Export a versioned reproducibility report."
        action={
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge tone="live" dot>
              Live metrics API
            </StatusBadge>
            <StatusBadge tone="static">Static integrity snapshot</StatusBadge>
            <StatusBadge tone="demo">Client export</StatusBadge>
          </div>
        }
      />

      {!metrics ? (
        loading ? (
          <LoadingState message="Loading metrics, gap analysis and integrity snapshot..." />
        ) : (
          <ErrorState
            title="Metrics unavailable"
            message={`The EuroSAT metrics payload could not be loaded: ${
              metricsError ?? "No usable payload was returned."
            }`}
            onRetry={() => void loadAll()}
          />
        )
      ) : (
        <>
          {metricsError && (
            <ErrorState
              compact
              message={`Metrics refresh failed: ${metricsError}`}
              onRetry={() => void loadAll()}
            />
          )}

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label="EuroSAT test accuracy"
              value={formatPercent(metrics.accuracy)}
              sublabel={`Macro-F1 ${metrics.macro_f1.toFixed(4)} · micro-F1 ${metrics.micro_f1.toFixed(4)}`}
              detail={`Cohen's κ ${metrics.cohen_kappa.toFixed(4)} · n = ${formatNumber(metrics.n_samples)} holdout tiles (${metrics.split})`}
              accent="#85B294"
              source="LIVE API"
            />
            <KpiCard
              label="ECE after temperature scaling"
              value={metrics.ece_after.toFixed(4)}
              sublabel={`Before ${metrics.ece_before.toFixed(4)} · T = ${metrics.temperature.toFixed(4)}`}
              detail={`NLL ${metrics.nll_before.toFixed(4)} → ${metrics.nll_after.toFixed(4)} · ${metrics.n_bins} bins · dataset-level test split`}
              accent="#D4A359"
              source="LIVE API"
            />
            <KpiCard
              label="ResNet50 parameters"
              value={formatNumber(metrics.total_parameters)}
              sublabel={metrics.architecture}
              detail={`${metrics.dataset.name} · ${metrics.dataset.patch_pixels}px patches · ${metrics.dataset.gsd_meters} m GSD`}
              accent="#8FA3AD"
              source="LIVE API"
            />
            <KpiCard
              label="Model–GFW agreement"
              value={gapGapValue}
              sublabel={
                gap
                  ? `McNemar p = ${gap.mcnemar.p_value.toFixed(4)} · b = ${gap.mcnemar.b}, c = ${gap.mcnemar.c}`
                  : "Gap analysis unavailable"
              }
              detail={
                gap
                  ? `${gap.n_tiles} tiles · Q2 ${gap.quadrant_counts.Q2} · ${gap.aoi.region} T1 ${gap.aoi.t1_year} → T2 ${gap.aoi.t2_year}`
                  : gapError
                    ? `Gap request failed: ${gapError}`
                    : loading
                      ? "Loading the gap analysis artifact..."
                      : "No usable gap analysis payload was returned."
              }
              accent={gap ? "#D46A4C" : "#76857F"}
              source={gap ? "LIVE API" : "UNAVAILABLE"}
            />
          </div>

          <div className="grid gap-4 xl:grid-cols-12">
            <section
              aria-labelledby="confusion-heading"
              className="portal-panel min-w-0 p-4 xl:col-span-7"
            >
              <SectionHeader
                id="confusion-heading"
                kicker="CONFUSION MATRIX"
                title="EuroSAT test confusion matrix"
                description="Counts on the 2,700-tile test split. Hover or select any cell to inspect its count, row share and row misclassification rate."
                action={
                  <StatusBadge tone="live" dot>
                    Live API
                  </StatusBadge>
                }
              />
              <div className="mt-3">
                <ConfusionMatrix
                  classes={metrics.classes}
                  matrix={metrics.confusion_matrix}
                  normalizedMatrix={metrics.normalized_confusion_matrix}
                />
              </div>
            </section>

            <section
              aria-labelledby="calibration-heading"
              className="portal-panel min-w-0 p-4 xl:col-span-5"
            >
              <SectionHeader
                id="calibration-heading"
                kicker="CALIBRATION EVIDENCE"
                title="Reliability and ECE comparison"
                description="Temperature scaling at T = 0.5794 improves test calibration. The payload has ECE and bin count, but no per-bin curve coordinates."
                action={
                  <StatusBadge tone="live" dot>
                    Live API
                  </StatusBadge>
                }
              />
              <div className="mt-3">
                <ReliabilityDiagram
                  eceBefore={metrics.ece_before}
                  eceAfter={metrics.ece_after}
                  nllBefore={metrics.nll_before}
                  nllAfter={metrics.nll_after}
                  temperature={metrics.temperature}
                  nBins={metrics.n_bins}
                />
              </div>
            </section>
          </div>

          <div className="grid gap-4 xl:grid-cols-12">
            <section
              aria-labelledby="class-table-heading"
              className="portal-panel min-w-0 p-4 xl:col-span-7"
            >
              <SectionHeader
                id="class-table-heading"
                kicker="PER-CLASS PERFORMANCE"
                title="Class metrics table"
                description="Ten EuroSAT classes from the test split. Select a column header to sort; select it again to reverse the order."
                action={
                  <StatusBadge tone="ok">
                    Support total {formatNumber(totalSupport)}
                  </StatusBadge>
                }
              />

              <div className="mt-3 overflow-x-auto border border-white/[0.08] bg-[#11181c]/20">
                <table className="w-full min-w-[660px] border-collapse text-left">
                  <caption className="sr-only">
                    EuroSAT test per-class precision, recall, F1, IoU and support
                    for the ten classes. Column headers are buttons that sort the
                    table. Total support is {totalSupport}.
                  </caption>
                  <thead>
                    <tr className="border-b border-white/10">
                      {SORT_COLUMNS.map((column) => (
                        <th
                          key={column.key}
                          scope="col"
                          aria-sort={ariaSortFor(column.key)}
                          className={`px-3 py-2 font-mono text-[8px] font-bold uppercase tracking-[0.1em] ${
                            column.numeric ? "text-right" : "text-left"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => toggleSort(column.key)}
                            className="inline-flex items-center gap-1 text-[#C2D5C9] transition-colors hover:text-[#EEF2F0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
                          >
                            {column.label}
                            {sortKey === column.key ? (
                              sortDirection === "asc" ? (
                                <ArrowUp
                                  className="h-3 w-3 text-[#85B294]"
                                  aria-hidden="true"
                                />
                              ) : (
                                <ArrowDown
                                  className="h-3 w-3 text-[#85B294]"
                                  aria-hidden="true"
                                />
                              )
                            ) : (
                              <ArrowUpDown
                                className="h-3 w-3 text-[#76857F]"
                                aria-hidden="true"
                              />
                            )}
                          </button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {sortedClasses.map((row) => (
                      <tr
                        key={row.class_name}
                        className="border-b border-white/[0.05] transition-colors hover:bg-white/[0.025]"
                      >
                        <th
                          scope="row"
                          className="px-3 py-2 font-mono text-[10px] font-bold text-[#A5B2AC]"
                        >
                          {row.class_name}
                        </th>
                        <td className="px-3 py-2 text-right font-mono text-[10px] tabular-nums text-[#A5B2AC]">
                          {row.precision.toFixed(4)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-[10px] tabular-nums text-[#A5B2AC]">
                          {row.recall.toFixed(4)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-[10px] font-bold tabular-nums text-[#EEF2F0]">
                          {row.f1.toFixed(4)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-[10px] tabular-nums text-[#A5B2AC]">
                          {row.iou.toFixed(4)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-[10px] tabular-nums text-[#A5B2AC]">
                          {formatNumber(row.support)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-white/10 bg-white/[0.025]">
                      <th
                        scope="row"
                        className="px-3 py-2 font-mono text-[9px] font-bold uppercase tracking-[0.09em] text-[#C2D5C9]"
                      >
                        Total
                      </th>
                      <td
                        colSpan={4}
                        className="px-3 py-2 text-right font-mono text-[8px] text-[#76857F]"
                      >
                        Accuracy {formatPercent(metrics.accuracy)} · macro-F1{" "}
                        {metrics.macro_f1.toFixed(4)} · κ{" "}
                        {metrics.cohen_kappa.toFixed(4)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-[10px] font-bold tabular-nums text-[#EEF2F0]">
                        {formatNumber(totalSupport)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>

            <section
              aria-labelledby="ledger-heading"
              className="portal-panel min-w-0 p-4 xl:col-span-5"
            >
              <SectionHeader
                id="ledger-heading"
                kicker="INTEGRITY LEDGER"
                title="Local verification snapshot"
                description="Static values recorded after executed local commands. Opening this page does not rerun the audit, pytest or ONNX parity checks."
                action={
                  integrity ? (
                    <StatusBadge
                      tone={
                        integrity.workspace_audit.status === "PASS"
                          ? "ok"
                          : "error"
                      }
                    >
                      {integrity.workspace_audit.checks_passed}/
                      {integrity.workspace_audit.checks_total} checks
                    </StatusBadge>
                  ) : (
                    <StatusBadge
                      tone={integrityError ? "error" : "static"}
                    >
                      {integrityError ? "Unavailable" : "Static artifact"}
                    </StatusBadge>
                  )
                }
              />

              <div className="mt-3">
                {integrity ? (
                  <>
                    <div className="border border-white/[0.08] bg-[#11181c]/20 p-3 font-mono text-[9px] leading-relaxed text-[#76857F]">
                      <p>
                        <span className="font-bold text-[#A5B2AC]">
                          Snapshot recorded:
                        </span>{" "}
                        {formatUtcDateTime(integrity.generated_at)}
                      </p>
                      <p className="mt-1">{integrity.verification_scope}</p>
                    </div>

                    <ul className="mt-2">
                      {ledgerRows.map((row) => (
                        <li
                          key={row.key}
                          className="border-b border-white/[0.06] py-2.5 last:border-b-0"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-1.5">
                            <span className="font-mono text-[10px] font-bold text-[#A5B2AC]">
                              {row.label}
                            </span>
                            <StatusBadge tone={row.tone}>
                              {row.value}
                            </StatusBadge>
                          </div>
                          <p className="mt-1 break-all font-mono text-[8px] leading-relaxed text-[#76857F]">
                            {row.detail}
                          </p>
                        </li>
                      ))}
                    </ul>

                    <details className="mt-2 border border-white/[0.08] bg-[#11181c]/20">
                      <summary className="cursor-pointer list-none px-3 py-2 font-mono text-[9px] font-bold uppercase tracking-[0.09em] text-[#C2D5C9] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#85B294]">
                        Verification notes ({integrity.notes.length})
                      </summary>
                      <ul className="space-y-1.5 border-t border-white/[0.07] px-4 py-2.5 font-mono text-[8.5px] leading-relaxed text-[#76857F]">
                        {integrity.notes.map((note, index) => (
                          <li
                            key={index}
                            className="list-disc"
                          >
                            {note}
                          </li>
                        ))}
                      </ul>
                    </details>

                    <p className="mt-3 border-l-2 border-[#8FA3AD]/55 bg-[#8FA3AD]/[0.04] px-3 py-2 font-mono text-[8px] leading-relaxed text-[#BCCAC4]">
                      Source:{" "}
                      <code className="text-[#A5B2AC]">
                        /data/api/integrity_summary.json
                      </code>
                      , a static artifact created after this project&apos;s
                      actual local verification runs. It is not a live CI result.
                    </p>
                  </>
                ) : integrityError ? (
                  <ErrorState
                    compact
                    message={`Integrity snapshot unavailable: ${integrityError}`}
                    onRetry={() => void loadAll()}
                  />
                ) : loading ? (
                  <LoadingState compact message="Loading integrity snapshot..." />
                ) : (
                  <ErrorState
                    compact
                    message="Integrity snapshot unavailable. No verification values are shown."
                    onRetry={() => void loadAll()}
                  />
                )}
              </div>
            </section>
          </div>

          <section
            aria-labelledby="export-heading"
            className="portal-panel min-w-0 p-4"
          >
            <SectionHeader
              id="export-heading"
              kicker="AUDIT REPORT EXPORT"
              title="Download reproducibility report"
              description="Builds a versioned JSON snapshot from the loaded metrics, gap analysis and integrity artifacts. It does not rerun any verification command or change project files."
              action={<StatusBadge tone="demo">Client-side download</StatusBadge>}
            />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <ul className="flex flex-wrap items-center gap-1.5 font-mono text-[8px]">
                <li className="border border-[#85B294]/30 bg-[#85B294]/[0.05] px-2 py-1 text-[#B7D2C0]">
                  metrics_summary.json · included
                </li>
                <li
                  className={`border px-2 py-1 ${
                    gap
                      ? "border-[#85B294]/30 bg-[#85B294]/[0.05] text-[#B7D2C0]"
                      : "border-[#D4A359]/35 bg-[#D4A359]/[0.06] text-[#E0C08A]"
                  }`}
                >
                  gap_analysis_summary.json ·{" "}
                  {gap ? "included" : "unavailable"}
                </li>
                <li
                  className={`border px-2 py-1 ${
                    integrity
                      ? "border-[#85B294]/30 bg-[#85B294]/[0.05] text-[#B7D2C0]"
                      : "border-[#D4A359]/35 bg-[#D4A359]/[0.06] text-[#E0C08A]"
                  }`}
                >
                  integrity_summary.json ·{" "}
                  {integrity ? "included" : "unavailable"}
                </li>
                <li className="border border-white/12 bg-white/[0.03] px-2 py-1 text-[#C2D5C9]">
                  8 documented limitations
                </li>
              </ul>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportCsv}
                  disabled={!metrics || !canExport}
                  className="portal-btn-secondary text-[10px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export per-class CSV
                </button>
                <button
                  type="button"
                  onClick={handleExport}
                  disabled={!metrics || !canExport}
                  className="portal-btn-primary text-[10px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export audit report JSON
                </button>
              </div>
            </div>
            <p className="mt-2.5 font-mono text-[8px] leading-relaxed text-[#76857F]">
              The export records the loaded values with their artifact
              timestamps. Missing gap or integrity artifacts are marked
              unavailable rather than replaced with estimated values.
            </p>
          </section>
        </>
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-4 left-4 right-4 z-[90] mx-auto flex max-w-md items-start gap-2 border bg-[#1A2429]/95 px-4 py-3 font-mono text-[10px] shadow-[0_16px_40px_rgba(0,0,0,0.5)] sm:left-auto sm:right-5 sm:mx-0 ${
            toast.tone === "ok"
              ? "border-[#85B294]/45 text-[#C9DDD1]"
              : "border-[#D4A359]/45 text-[#EAD3AE]"
          }`}
        >
          {toast.tone === "ok" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#85B294]" />
          ) : (
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#D4A359]" />
          )}
          <span className="flex-1">{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="shrink-0 text-[#76857F] hover:text-[#EEF2F0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
