"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Send, X } from "lucide-react";
import EmptyState from "@/components/portal/EmptyState";
import ErrorState from "@/components/portal/ErrorState";
import KpiCard from "@/components/portal/KpiCard";
import LoadingState from "@/components/portal/LoadingState";
import Modal from "@/components/portal/Modal";
import SectionHeader from "@/components/portal/SectionHeader";
import StatusBadge from "@/components/portal/StatusBadge";
import GapDonut from "@/components/portal/charts/GapDonut";
import SectorHeatmap from "@/components/portal/charts/SectorHeatmap";
import TransitionBarChart from "@/components/portal/charts/TransitionBarChart";
import { getJson } from "@/lib/apiClient";
import {
  buildRegionSectors,
  getFeatureKey,
  makeAlertId,
} from "@/lib/analytics";
import {
  FIELD_VERDICT_LABELS,
  OFFICER_OPTIONS,
  QUADRANT_META,
  STATUS_META,
  formatPercent,
  formatUtcDateTime,
} from "@/lib/portalData";
import { hasPermission } from "@/lib/permissions";
import { useOperationalState } from "@/lib/useOperationalState";
import { usePortalAuth } from "@/state/portalAuth";
import {
  describeApiError,
  validateFeatureCollection,
  validateGapSummary,
  validateGradcamPayload,
  validateHealth,
  validateIntegritySummary,
  validateMetrics,
} from "@/lib/validation";
import type { PortalAlert } from "@/types/alerts";
import type {
  GapFeature,
  GapFeatureCollection,
  GapSummary,
  QuadrantFilter,
  QuadrantId,
} from "@/types/gapAnalysis";
import type { HealthStatus, MetricsSummary } from "@/types/metrics";
import type { GradcamSamplesPayload } from "@/types/prediction";
import type { IntegritySummary } from "@/types/portal";

type QueueItem =
  | {
      kind: "alert";
      key: string;
      alert: PortalAlert;
      tileId: string;
      sectorLabel: string | null;
    }
  | {
      kind: "feature";
      key: string;
      feature: GapFeature;
      featureKey: string;
      tileId: string;
      sectorLabel: string | null;
    };

interface AuditEntry {
  id: string;
  timestamp: string;
  title: string;
  detail: string;
  source: "ARTIFACT" | "API HEALTH" | "STATIC ARTIFACT" | "LOCAL DEMO";
}

const QUADRANT_PRIORITY: Record<QuadrantId, number> = {
  Q2: 0,
  Q1: 1,
  Q3: 2,
  Q4: 3,
};

function auditTone(
  source: AuditEntry["source"]
): "live" | "static" | "demo" {
  if (source === "LOCAL DEMO") return "demo";
  if (source === "API HEALTH") return "live";
  return "static";
}

function statusTone(status: PortalAlert["status"]): "warn" | "ok" | "static" {
  if (status === "VERIFIED") return "ok";
  if (status === "DETECTED") return "static";
  return "warn";
}

type QueueStatusFilter = "ALL" | "PENDING" | "DISPATCHED" | "VERIFIED";
type QueueSortKey = "priority" | "confidence" | "loss";

export default function CommandCenterPage() {
  const router = useRouter();
  const { session, switchRole } = usePortalAuth();
  const canUpdateAlertStatus = hasPermission(session?.roleId, "update_alert_status");
  const { state, dispatchAlert } = useOperationalState();

  const [metrics, setMetrics] = useState<MetricsSummary | null>(null);
  const [gap, setGap] = useState<GapSummary | null>(null);
  const [collection, setCollection] = useState<GapFeatureCollection | null>(
    null
  );
  const [aux, setAux] = useState<{
    health: HealthStatus | null;
    gradcam: GradcamSamplesPayload | null;
    integrity: IntegritySummary | null;
  }>({ health: null, gradcam: null, integrity: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestIdRef = useRef(0);

  const [quadrantFilter, setQuadrantFilter] = useState<QuadrantFilter>("ALL");
  const [statusFilter, setStatusFilter] = useState<QueueStatusFilter>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<QueueSortKey>("priority");
  const [selectedSectorId, setSelectedSectorId] = useState<string | null>(null);
  const [dispatchTarget, setDispatchTarget] = useState<QueueItem | null>(null);
  const [officer, setOfficer] = useState("R. Nair");
  const [dispatchNotes, setDispatchNotes] = useState("");
  const [dispatchError, setDispatchError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setError(null);
    const [metricsResult, gapResult, geoResult, healthResult, gradcamResult, integrityResult] =
      await Promise.allSettled([
        getJson("/api/v1/metrics", {
          validate: validateMetrics,
          timeoutMs: 8000,
        }),
        getJson("/api/v1/gap-analysis", {
          validate: validateGapSummary,
          timeoutMs: 8000,
        }),
        getJson("/data/api/quadrants_sample.geojson", {
          validate: validateFeatureCollection,
          timeoutMs: 8000,
        }),
        getJson("/api/health", {
          validate: validateHealth,
          timeoutMs: 7000,
        }),
        getJson("/data/api/gradcam_samples.json", {
          validate: validateGradcamPayload,
          timeoutMs: 8000,
        }),
        getJson("/data/api/integrity_summary.json", {
          validate: validateIntegritySummary,
          timeoutMs: 7000,
        }),
      ]);
    if (requestId !== requestIdRef.current) return;

    if (
      metricsResult.status === "rejected" ||
      gapResult.status === "rejected" ||
      geoResult.status === "rejected"
    ) {
      const failed = [metricsResult, gapResult, geoResult].find(
        (result): result is PromiseRejectedResult =>
          result.status === "rejected"
      );
      setMetrics(null);
      setGap(null);
      setCollection(null);
      setError(describeApiError(failed?.reason));
      setLoading(false);
      return;
    }

    setMetrics(metricsResult.value);
    setGap(gapResult.value);
    setCollection(geoResult.value);
    setAux({
      health: healthResult.status === "fulfilled" ? healthResult.value : null,
      gradcam:
        gradcamResult.status === "fulfilled" ? gradcamResult.value : null,
      integrity:
        integrityResult.status === "fulfilled" ? integrityResult.value : null,
    });
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadData();
    return () => {
      requestIdRef.current += 1;
    };
  }, [loadData]);

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(null), 6000);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  const sectors = useMemo(
    () => buildRegionSectors(collection),
    [collection]
  );
  const selectedSector =
    sectors.find((sector) => sector.id === selectedSectorId) ?? null;

  const sectorByFeature = useMemo(() => {
    const map = new Map<string, string>();
    for (const sector of sectors) {
      for (const id of sector.featureIds) map.set(id, sector.label);
    }
    return map;
  }, [sectors]);

  const queue = useMemo<QueueItem[]>(() => {
    if (!collection) return [];
    const alerts = state.dispatchedAlerts;
    const dispatchedTileIds = new Set(alerts.map((alert) => alert.tileId));
    const selectedKeys = selectedSector
      ? new Set(selectedSector.featureIds)
      : null;
    const query = searchQuery.trim().toLowerCase();

    const alertItems: QueueItem[] = [];
    if (statusFilter === "ALL" || statusFilter === "DISPATCHED" || statusFilter === "VERIFIED") {
      for (const alert of alerts) {
        if (quadrantFilter !== "ALL" && alert.quadrant !== quadrantFilter) {
          continue;
        }
        if (statusFilter === "DISPATCHED" && alert.status !== "DISPATCHED") continue;
        if (statusFilter === "VERIFIED" && alert.status !== "VERIFIED") continue;
        let featureKey: string | null = null;
        if (alert.tileId.startsWith("tile-")) {
          featureKey = alert.tileId.slice(5);
          if (selectedKeys && !selectedKeys.has(featureKey)) continue;
        } else if (selectedKeys) {
          continue;
        }
        const sectorLabel = featureKey ? sectorByFeature.get(featureKey) ?? null : null;
        if (query) {
          const hay = `${alert.id} ${alert.tileId} ${alert.t1Class} ${alert.t2Class} ${alert.assignedOfficer} ${sectorLabel ?? ""}`.toLowerCase();
          if (!hay.includes(query)) continue;
        }
        alertItems.push({
          kind: "alert",
          key: `alert-${alert.id}`,
          alert,
          tileId: alert.tileId,
          sectorLabel,
        });
      }
      alertItems.sort(
        (a, b) =>
          new Date(b.kind === "alert" ? b.alert.timestamp : 0).getTime() -
          new Date(a.kind === "alert" ? a.alert.timestamp : 0).getTime()
      );
    }

    const featureItems: QueueItem[] = [];
    if (statusFilter === "ALL" || statusFilter === "PENDING") {
      for (const feature of collection.features) {
        if (!feature || !feature.properties) continue;
        const props = feature.properties;
        if (props.gap_quadrant === "Q4") continue;
        const featureKey = getFeatureKey(feature);
        const tileId = `tile-${featureKey}`;
        if (dispatchedTileIds.has(tileId)) continue;
        if (selectedKeys && !selectedKeys.has(featureKey)) continue;
        if (
          quadrantFilter !== "ALL" &&
          props.gap_quadrant !== quadrantFilter
        ) {
          continue;
        }
        const sectorLabel = sectorByFeature.get(featureKey) ?? null;
        if (query) {
          const previewId = makeAlertId(tileId, props.gap_quadrant);
          const hay = `${previewId} ${tileId} ${props.class_T1} ${props.class_T2} ${props.gap_quadrant} ${sectorLabel ?? ""}`.toLowerCase();
          if (!hay.includes(query)) continue;
        }
        featureItems.push({
          kind: "feature",
          key: `feature-${featureKey}`,
          feature,
          featureKey,
          tileId,
          sectorLabel,
        });
      }
      featureItems.sort((a, b) => {
        if (a.kind !== "feature" || b.kind !== "feature") return 0;
        if (sortBy === "loss") {
          return b.feature.properties.gfw_loss_frac - a.feature.properties.gfw_loss_frac;
        }
        if (sortBy === "confidence") {
          return b.feature.properties.conf_T2 - a.feature.properties.conf_T2;
        }
        const priority =
          QUADRANT_PRIORITY[a.feature.properties.gap_quadrant] -
          QUADRANT_PRIORITY[b.feature.properties.gap_quadrant];
        if (priority !== 0) return priority;
        return (
          b.feature.properties.conf_T2 - a.feature.properties.conf_T2
        );
      });
    }

    return [...alertItems, ...featureItems];
  }, [
    collection,
    quadrantFilter,
    searchQuery,
    sectorByFeature,
    selectedSector,
    sortBy,
    state.dispatchedAlerts,
    statusFilter,
  ]);

  const auditEntries = useMemo<AuditEntry[]>(() => {
    const entries: AuditEntry[] = [];
    if (metrics) {
      entries.push({
        id: "metrics-generated",
        timestamp: metrics.generated_at,
        title: "EuroSAT test evaluation and calibration completed",
        detail: `Accuracy ${(metrics.accuracy * 100).toFixed(2)}% · macro-F1 ${metrics.macro_f1.toFixed(4)} · ECE ${metrics.ece_before.toFixed(4)} → ${metrics.ece_after.toFixed(4)} · T=${metrics.temperature.toFixed(4)}`,
        source: "ARTIFACT",
      });
    }
    if (gap) {
      entries.push({
        id: "gap-generated",
        timestamp: gap.generated_at,
        title: "Bi-temporal spatial gap analysis generated",
        detail: `${gap.n_tiles} tiles · Q2 ${gap.quadrant_counts.Q2} · McNemar p=${gap.mcnemar.p_value.toFixed(4)} · Moran's I ${gap.morans_i ? gap.morans_i.I.toFixed(4) : "unavailable"}`,
        source: "ARTIFACT",
      });
    }
    if (aux.gradcam) {
      entries.push({
        id: "gradcam-generated",
        timestamp: aux.gradcam.generated_at,
        title: "Grad-CAM sample attribution artifact generated",
        detail: `${aux.gradcam.samples.length} test patches · target layer ${aux.gradcam.target_layer}`,
        source: "ARTIFACT",
      });
    }
    if (aux.health?.artifact_timestamps) {
      for (const [name, timestamp] of Object.entries(
        aux.health.artifact_timestamps
      )) {
        if (!timestamp) continue;
        entries.push({
          id: `health-${name}`,
          timestamp,
          title: `Artifact served: ${name}`,
          detail: `File-modification timestamp reported by /api/health · runtime ${aux.health.runtime_mode}`,
          source: "API HEALTH",
        });
      }
    }
    if (aux.integrity) {
      entries.push({
        id: "integrity-verified",
        timestamp: aux.integrity.generated_at,
        title: "Workspace audit, pytest and ONNX parity snapshot recorded",
        detail: `${aux.integrity.workspace_audit.checks_passed}/${aux.integrity.workspace_audit.checks_total} audit checks · ${aux.integrity.pytest.passed} pytest passed · ONNX max |Δ| ${aux.integrity.onnx_parity.max_abs_diff.toExponential(2)}`,
        source: "STATIC ARTIFACT",
      });
    }
    for (const alert of state.dispatchedAlerts) {
      entries.push({
        id: `alert-${alert.id}`,
        timestamp: alert.timestamp,
        title: `Alert dispatched: ${alert.id}`,
        detail: `${alert.tileId} · ${alert.quadrant} · ${alert.t1Class} → ${alert.t2Class} · assigned ${alert.assignedOfficer} · ${alert.sourceLabel}`,
        source: "LOCAL DEMO",
      });
    }
    for (const verdict of state.fieldVerdicts) {
      entries.push({
        id: `verdict-${verdict.alertId}`,
        timestamp: verdict.verifiedAt,
        title: `Field verdict recorded: ${verdict.alertId}`,
        detail: `${FIELD_VERDICT_LABELS[verdict.verdict]} · officer ${verdict.officer}`,
        source: "LOCAL DEMO",
      });
    }
    return entries.sort((a, b) => {
      const bTime = new Date(b.timestamp).getTime();
      const aTime = new Date(a.timestamp).getTime();
      return (Number.isFinite(bTime) ? bTime : 0) - (Number.isFinite(aTime) ? aTime : 0);
    });
  }, [aux, gap, metrics, state.dispatchedAlerts, state.fieldVerdicts]);

  const openDispatch = (item: QueueItem) => {
    setDispatchTarget(item);
    setDispatchError(null);
    setDispatchNotes("");
    setOfficer(
      item.kind === "alert" && item.alert.assignedOfficer !== "Unassigned"
        ? item.alert.assignedOfficer
        : "R. Nair"
    );
  };

  const closeDispatch = () => {
    setDispatchTarget(null);
    setDispatchError(null);
  };

  const handleConfirmDispatch = () => {
    if (!canUpdateAlertStatus) {
      setDispatchError("Your active role lacks update_alert_status permission.");
      return;
    }
    if (!dispatchTarget || dispatchTarget.kind !== "feature") return;
    const props = dispatchTarget.feature.properties;
    const alertId = makeAlertId(dispatchTarget.tileId, props.gap_quadrant);
    const result = dispatchAlert({
      id: alertId,
      tileId: dispatchTarget.tileId,
      quadrant: props.gap_quadrant,
      lat: props.center[1],
      lon: props.center[0],
      t1Class: props.class_T1,
      t2Class: props.class_T2,
      confidence: props.conf_T2,
      ndviDelta: null,
      hansenStatus: `GFW loss fraction ${(props.gfw_loss_frac * 100).toFixed(1)}% · ${props.gfw_deforestation ? "loss flag" : "no loss flag"}`,
      analystVerdict: null,
      technicalNotes: `Gap artifact: ${props.change_category}.`,
      dispatchNotes,
      assignedOfficer: officer,
      source: "command-queue",
      sourceLabel: "Command escalation queue",
    });
    if (!result.ok) {
      if (result.reason === "duplicate") {
        setDispatchError(
          `This tile already has a dispatched alert (${result.alert?.id ?? alertId}). Duplicate dispatch is blocked.`
        );
      } else if (result.reason === "storage") {
        setDispatchError(
          "Browser storage is unavailable. The dispatch was not saved."
        );
      } else {
        setDispatchError("The alert record is incomplete. Dispatch cancelled.");
      }
      return;
    }
    setFeedback(
      `Alert ${alertId} dispatched to ${officer}. It is now visible in Field Verification.`
    );
    setDispatchTarget(null);
  };

  const activeFilters: string[] = [];
  if (quadrantFilter !== "ALL") activeFilters.push(`Quadrant ${quadrantFilter}`);
  if (statusFilter !== "ALL") activeFilters.push(`Status ${statusFilter}`);
  if (selectedSector) activeFilters.push(`Sector ${selectedSector.label}`);
  if (searchQuery.trim()) activeFilters.push(`Search "${searchQuery.trim()}"`);

  const clearFilters = () => {
    setQuadrantFilter("ALL");
    setStatusFilter("ALL");
    setSearchQuery("");
    setSelectedSectorId(null);
  };

  const gapMetricValues = gap?.metrics;
  const morans = gap?.morans_i ?? null;
  const significant =
    gap !== null ? gap.mcnemar.p_value < 0.05 : false;

  return (
    <div className="space-y-5">
      <SectionHeader
        kicker="FOREST COMMAND // EXECUTIVE OVERVIEW"
        title="Forest Command Center"
        description="Regional gap intelligence from the calibrated ResNet50 + Hansen GFC comparison. Live API metrics are separated from static artifacts and browser-local alert state."
        action={
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge tone="live" dot>
              Live API
            </StatusBadge>
            <StatusBadge tone="demo">Alerts: local demo</StatusBadge>
          </div>
        }
      />

      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-start justify-between gap-3 border border-[#85B294]/35 bg-[#85B294]/[0.06] px-3 py-2.5 font-mono text-[10px] text-[#C9DDD1]"
        >
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss confirmation"
            className="shrink-0 text-[#76857F] hover:text-[#EEF2F0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {loading ? (
        <LoadingState message="Loading metrics, gap summary and tile geometry..." />
      ) : error ? (
        <ErrorState
          title="Command telemetry unavailable"
          message={`${error} No metrics, quadrant counts or queue items are shown until the request succeeds.`}
          onRetry={() => void loadData()}
        />
      ) : !metrics || !gap ? (
        <EmptyState
          title="No telemetry loaded"
          message="The API returned no usable metrics or gap summary. Use Retry to request the data again."
        />
      ) : (
        <>
          <section
            aria-label="Executive key performance indicators"
            className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5"
          >
            <KpiCard
              label="ResNet50 Test Accuracy"
              value={`${(metrics.accuracy * 100).toFixed(2)}%`}
              sublabel={`Macro-F1 ${metrics.macro_f1.toFixed(4)} · κ ${metrics.cohen_kappa.toFixed(4)}`}
              detail={`${metrics.n_samples.toLocaleString("en-US")} holdout patches · ${metrics.total_parameters.toLocaleString("en-US")} parameters`}
              accent="#85B294"
              source="LIVE API"
            />
            <KpiCard
              label="Calibrated ECE"
              value={metrics.ece_after.toFixed(4)}
              sublabel={`Before ${metrics.ece_before.toFixed(4)} · T = ${metrics.temperature.toFixed(4)}`}
              detail={`NLL ${metrics.nll_before.toFixed(4)} → ${metrics.nll_after.toFixed(4)} · ${metrics.n_bins} bins`}
              accent="#D4A359"
              source="LIVE API"
            />
            <KpiCard
              label="Q2 Unreported Clearings"
              value={String(gap.quadrant_counts.Q2)}
              sublabel={`${gap.quadrant_area_ha.Q2.toFixed(2)} ha · ${((gap.quadrant_counts.Q2 / Math.max(1, gap.n_tiles)) * 100).toFixed(1)}% of sample tiles`}
              detail="Model omission gap (GFW-only): loss flagged by Hansen but not by the tile-scale model."
              accent="#D4A359"
              source="LIVE API"
            />
            <KpiCard
              label="McNemar's Statistical Significance"
              value={`χ² ${gap.mcnemar.statistic.toFixed(3)}`}
              sublabel={`p = ${gap.mcnemar.p_value.toFixed(4)} · df = ${gap.mcnemar.dof ?? 1}`}
              detail={`b = ${gap.mcnemar.b}, c = ${gap.mcnemar.c} · ${significant ? "significant at α = 0.05" : "not significant at α = 0.05"}`}
              accent="#8FA3AD"
              source="LIVE API"
            />
            <KpiCard
              label="Moran's Spatial Autocorrelation"
              value={morans ? `I = ${morans.I.toFixed(4)}` : "Unavailable"}
              sublabel={
                morans
                  ? `p = ${morans.p_value.toFixed(3)} · ${morans.permutations} permutations`
                  : "No morans_i block in the gap artifact"
              }
              detail={
                morans
                  ? "Conditional-permutation test for spatial clustering of discrepancies."
                  : "No spatial autocorrelation value is shown."
              }
              accent="#85B294"
              source={morans ? "LIVE API" : "UNAVAILABLE"}
            />
          </section>

          <div className="grid gap-4 xl:grid-cols-12">
            <section
              aria-labelledby="sector-matrix-heading"
              className="portal-panel min-w-0 p-4 xl:col-span-7"
            >
              <SectionHeader
                id="sector-matrix-heading"
                kicker="REGIONAL SECTOR MATRIX"
                title="Canopy loss and gap intensity"
                description="Five by five coordinate sectors derived from the 15 by 15 tile grid. Cell colour shows mean Hansen loss fraction; the badge shows flagged Q1–Q3 tiles. Select a sector to filter the escalation queue."
                action={<StatusBadge tone="static">Static artifact</StatusBadge>}
              />
              <div className="mt-4">
                {gapMetricValues && (
                  <p className="mb-3 font-mono text-[9px] leading-relaxed text-[#76857F]">
                    AOI {gap.aoi.region} · {gap.aoi.crs} · T1 {gap.aoi.t1_year} → T2{" "}
                    {gap.aoi.t2_year} · {gap.n_tiles} tiles ×{" "}
                    {gap.tile_area_ha.toFixed(2)} ha · agreement{" "}
                    {(gapMetricValues.agreement_rate * 100).toFixed(2)}% ·
                    omission discrepancy{" "}
                    {(gapMetricValues.omission_discrepancy_rate * 100).toFixed(1)}%
                  </p>
                )}
                <SectorHeatmap
                  sectors={sectors}
                  selectedSectorId={selectedSectorId}
                  onSelect={setSelectedSectorId}
                />
                {selectedSector && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border border-white/[0.08] bg-[#11181c]/25 px-3 py-2 font-mono text-[9px] text-[#C2D5C9]">
                    <span>
                      Sector {selectedSector.label} · mean loss{" "}
                      {selectedSector.lossPercent.toFixed(1)}% · gap intensity{" "}
                      {selectedSector.gapIntensity.toFixed(1)}% ·{" "}
                      {selectedSector.alertCount} flagged tile
                      {selectedSector.alertCount === 1 ? "" : "s"} · dominant{" "}
                      {selectedSector.dominantQuadrant} ·{" "}
                      {selectedSector.lat.toFixed(4)},{" "}
                      {selectedSector.lon.toFixed(4)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedSectorId(null)}
                      className="border border-white/15 px-2 py-1 text-[8px] font-bold uppercase tracking-[0.1em] text-[#A5B2AC] hover:border-[#85B294]/40 hover:text-[#85B294] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
                    >
                      Clear sector
                    </button>
                  </div>
                )}
              </div>
            </section>

            <section
              aria-labelledby="gap-donut-heading"
              className="portal-panel min-w-0 p-4 xl:col-span-5"
            >
              <SectionHeader
                id="gap-donut-heading"
                kicker="SPATIAL GAP TAXONOMY"
                title="Q1–Q4 gap share"
                description="Select a segment or legend item to filter the escalation queue."
                action={<StatusBadge tone="live">Live API</StatusBadge>}
              />
              <div className="mt-4">
                <GapDonut
                  counts={gap.quadrant_counts}
                  selected={quadrantFilter}
                  onSelect={setQuadrantFilter}
                />
              </div>
              <div className="mt-4 space-y-2 border-t border-white/[0.07] pt-3">
                {(Object.keys(QUADRANT_META) as QuadrantId[]).map((quadrant) => {
                  const meta = QUADRANT_META[quadrant];
                  return (
                    <div
                      key={quadrant}
                      className="flex items-start gap-2 font-mono text-[9px] leading-relaxed"
                    >
                      <span
                        aria-hidden="true"
                        className="mt-1 inline-block h-1.5 w-1.5 shrink-0 rounded-full"
                        style={{ backgroundColor: meta.color }}
                      />
                      <p className="text-[#76857F]">
                        <span style={{ color: meta.color }}>{quadrant}</span>{" "}
                        {meta.label}: {gap.quadrant_counts[quadrant]} tiles ·{" "}
                        {gap.quadrant_area_ha[quadrant].toFixed(2)} ha
                      </p>
                    </div>
                  );
                })}
              </div>
              {quadrantFilter !== "ALL" && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border border-white/[0.08] bg-[#11181c]/25 px-3 py-2 font-mono text-[9px] text-[#C2D5C9]">
                  <span>
                    Queue filtered to {quadrantFilter}:{" "}
                    {gap.quadrant_counts[quadrantFilter]} tiles ·{" "}
                    {gap.quadrant_area_ha[quadrantFilter].toFixed(2)} ha
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuadrantFilter("ALL")}
                    className="border border-white/15 px-2 py-1 text-[8px] font-bold uppercase tracking-[0.1em] text-[#A5B2AC] hover:border-[#85B294]/40 hover:text-[#85B294] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
                  >
                    Clear quadrant
                  </button>
                </div>
              )}
            </section>
          </div>

          <div className="grid gap-4 xl:grid-cols-12">
            <section
              aria-labelledby="queue-heading"
              className="portal-panel min-w-0 p-4 xl:col-span-7"
            >
              <SectionHeader
                id="queue-heading"
                kicker="OPERATIONS // ESCALATION QUEUE"
                title="Actionable gap and dispatch queue"
                description="Flagged Q1–Q3 tiles from the gap artifact plus dispatched alerts from shared browser state. The tile artifact has no NDVI delta field and no 0.96 confidence gate, so no NDVI threshold is applied."
                action={
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge tone="warn">{queue.length} items</StatusBadge>
                    {activeFilters.length > 0 && (
                      <button
                        type="button"
                        onClick={clearFilters}
                        className="border border-white/15 px-2 py-1 font-mono text-[8px] font-bold uppercase tracking-[0.1em] text-[#A5B2AC] hover:border-[#85B294]/40 hover:text-[#85B294] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
                      >
                        Clear filters
                      </button>
                    )}
                  </div>
                }
              />
              {activeFilters.length > 0 && (
                <p className="mt-2 font-mono text-[9px] text-[#E0C08A]">
                  Active filters: {activeFilters.join(" · ")}
                </p>
              )}

              <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto_auto]">
                <label className="block">
                  <span className="sr-only">Search queue by tile, alert ID, or class</span>
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    placeholder="Search tile ID, alert ID, class, officer..."
                    className="portal-field"
                  />
                </label>
                <label className="block">
                  <span className="sr-only">Filter queue by alert status</span>
                  <select
                    value={statusFilter}
                    onChange={(event) =>
                      setStatusFilter(event.target.value as QueueStatusFilter)
                    }
                    aria-label="Filter queue by status"
                    className="portal-field"
                  >
                    <option value="ALL">Status: All</option>
                    <option value="PENDING">Pending Dispatch</option>
                    <option value="DISPATCHED">Dispatched</option>
                    <option value="VERIFIED">Verified</option>
                  </select>
                </label>
                <label className="block">
                  <span className="sr-only">Sort unescalated tiles</span>
                  <select
                    value={sortBy}
                    onChange={(event) =>
                      setSortBy(event.target.value as QueueSortKey)
                    }
                    aria-label="Sort queue items"
                    className="portal-field"
                  >
                    <option value="priority">Sort: Quadrant priority</option>
                    <option value="confidence">Sort: T2 confidence</option>
                    <option value="loss">Sort: Hansen loss frac</option>
                  </select>
                </label>
              </div>

              {queue.length === 0 ? (
                <div className="mt-4">
                  <EmptyState
                    title="No queue items"
                    message={
                      activeFilters.length > 0
                        ? "No gap tile or dispatched alert matches the active region and quadrant filters."
                        : "The current gap artifact has no flagged Q1–Q3 tiles and no dispatched alerts."
                    }
                    action={
                      activeFilters.length > 0 ? (
                        <button
                          type="button"
                          onClick={clearFilters}
                          className="portal-btn-secondary mt-1 text-[9px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
                        >
                          Clear filters
                        </button>
                      ) : undefined
                    }
                  />
                </div>
              ) : (
                <ul className="mt-3 space-y-2.5">
                  {queue.map((item) => {
                    const isAlert = item.kind === "alert";
                    const quadrant: QuadrantId = isAlert
                      ? item.alert.quadrant
                      : item.feature.properties.gap_quadrant;
                    const meta = QUADRANT_META[quadrant];
                    const previewId = isAlert
                      ? item.alert.id
                      : makeAlertId(item.tileId, quadrant);
                    const props = isAlert
                      ? null
                      : item.feature.properties;
                    const coords = isAlert
                      ? item.alert.lat !== null && item.alert.lon !== null
                        ? `${item.alert.lat.toFixed(4)}, ${item.alert.lon.toFixed(4)}`
                        : "Not supplied"
                      : `${props?.center[1].toFixed(4)}, ${props?.center[0].toFixed(4)}`;
                    const detection = isAlert
                      ? `${item.alert.t1Class} → ${item.alert.t2Class}`
                      : `${props?.class_T1} → ${props?.class_T2}`;
                    const confidence = isAlert
                      ? item.alert.confidence !== null
                        ? formatPercent(item.alert.confidence, 1)
                        : "Not supplied"
                      : `T1 ${((props?.conf_T1 ?? 0) * 100).toFixed(1)}% / T2 ${((props?.conf_T2 ?? 0) * 100).toFixed(1)}%`;
                    const ndvi = isAlert
                      ? item.alert.ndviDelta !== null
                        ? item.alert.ndviDelta.toFixed(3)
                        : "Not supplied"
                      : "Not in artifact";
                    const hansen = isAlert
                      ? item.alert.hansenStatus
                      : `Loss frac ${((props?.gfw_loss_frac ?? 0) * 100).toFixed(1)}% · ${props?.gfw_deforestation ? "loss flag" : "no loss flag"}`;
                    const statusLabel = isAlert
                      ? item.alert.status
                      : "PENDING DISPATCH";
                    return (
                      <li
                        key={item.key}
                        className="border border-white/[0.08] bg-[#1A2429]/80 p-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="break-all font-mono text-[11px] font-bold text-[#EEF2F0]">
                                {previewId}
                              </span>
                              <StatusBadge tone={isAlert ? statusTone(item.alert.status) : "warn"}>
                                {statusLabel}
                              </StatusBadge>
                              <span
                                className="inline-flex items-center gap-1 border px-1.5 py-0.5 font-mono text-[8px] font-bold uppercase tracking-[0.08em]"
                                style={{
                                  borderColor: `${meta.color}55`,
                                  color: meta.color,
                                }}
                              >
                                {quadrant} {meta.shortLabel}
                              </span>
                            </div>
                            <p className="mt-1 font-mono text-[9px] text-[#76857F]">
                              {item.sectorLabel
                                ? `Sector ${item.sectorLabel}`
                                : "No sector label"}{" "}
                              · Tile {item.tileId}
                            </p>
                          </div>
                          <StatusBadge tone={isAlert ? "demo" : "static"}>
                            {isAlert ? "Local state" : "Gap artifact"}
                          </StatusBadge>
                        </div>

                        <dl className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-white/[0.06] pt-2.5 font-mono text-[9px] sm:grid-cols-3">
                          <div>
                            <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                              Coordinates (lat, lon)
                            </dt>
                            <dd className="mt-0.5 text-[#A5B2AC]">{coords}</dd>
                          </div>
                          <div>
                            <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                              Classification
                            </dt>
                            <dd className="mt-0.5 break-words text-[#A5B2AC]">
                              {detection}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                              Confidence
                            </dt>
                            <dd className="mt-0.5 text-[#A5B2AC]">{confidence}</dd>
                          </div>
                          <div>
                            <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                              NDVI delta
                            </dt>
                            <dd className="mt-0.5 text-[#E0C08A]">{ndvi}</dd>
                          </div>
                          <div className="col-span-2">
                            <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                              Hansen GFC status
                            </dt>
                            <dd className="mt-0.5 break-words text-[#A5B2AC]">
                              {hansen}
                            </dd>
                          </div>
                          {isAlert && (
                            <div className="col-span-2 sm:col-span-3">
                              <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                                Dispatch
                              </dt>
                              <dd className="mt-0.5 break-words text-[#A5B2AC]">
                                {item.alert.assignedOfficer} ·{" "}
                                {formatUtcDateTime(item.alert.timestamp)}
                                {item.alert.analystVerdict
                                  ? ` · analyst verdict ${item.alert.analystVerdict}`
                                  : ""}
                              </dd>
                            </div>
                          )}
                        </dl>

                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              switchRole("analyst");
                              router.push(
                                `/portal/analyst?tile=${encodeURIComponent(item.tileId)}`
                              );
                            }}
                            title="Switches demo session to Remote Sensing Analyst to inspect this tile in the Lab"
                            className="portal-btn-secondary text-[9px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
                          >
                            Demo switch → Analyst Lab
                            <ArrowUpRight className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openDispatch(item)}
                            disabled={!isAlert && !canUpdateAlertStatus}
                            className="portal-btn-primary text-[9px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
                          >
                            {isAlert
                              ? "View dispatch"
                              : "Dispatch Field Ranger"}
                            <Send className="h-3 w-3" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section
              aria-labelledby="transition-heading"
              className="portal-panel min-w-0 p-4 xl:col-span-5"
            >
              <SectionHeader
                id="transition-heading"
                kicker="BI-TEMPORAL TRANSITION"
                title="Detection comparison, 2017–2024"
                description="ResNet50 detections = Q1 + Q3. Hansen GFC baseline loss = Q1 + Q2. Verified unreported gap = Q2. Counts describe the 225-tile sample."
                action={<StatusBadge tone="live">Live API</StatusBadge>}
              />
              <div className="mt-4">
                <TransitionBarChart
                  detections={
                    gap.quadrant_counts.Q1 + gap.quadrant_counts.Q3
                  }
                  hansenLoss={gap.quadrant_counts.Q1 + gap.quadrant_counts.Q2}
                  unreportedGap={gap.quadrant_counts.Q2}
                  t1Year={gap.aoi.t1_year}
                  t2Year={gap.aoi.t2_year}
                />
              </div>
              <p className="mt-3 border-t border-white/[0.07] pt-2.5 font-mono text-[9px] leading-relaxed text-[#76857F]">
                Single-year records are not present in the artifact. Selecting a
                year shows an explicit unavailable state instead of an invented
                annual value.
              </p>
            </section>
          </div>

          <section
            aria-labelledby="audit-log-heading"
            className="portal-panel min-w-0 p-4"
          >
            <SectionHeader
              id="audit-log-heading"
              kicker="SYSTEM INFERENCE AUDIT LOG"
              title="Artifact and workspace activity"
              description="Artifact and health timestamps come from real files or API responses. LOCAL DEMO records describe browser actions saved in localStorage; they are not server audit records."
              action={
                <div className="flex flex-wrap items-center gap-1.5">
                  <StatusBadge tone="static">Artifacts</StatusBadge>
                  <StatusBadge tone="live">API health</StatusBadge>
                  <StatusBadge tone="demo">Local demo</StatusBadge>
                </div>
              }
            />
            {auditEntries.length === 0 ? (
              <div className="mt-4">
                <EmptyState
                  title="No audit records"
                  message="No artifact timestamps or local activity records are available yet."
                />
              </div>
            ) : (
              <ol className="mt-4 max-h-[420px] space-y-1.5 overflow-y-auto pr-1">
                {auditEntries.map((entry) => (
                  <li
                    key={entry.id}
                    className="grid gap-1.5 border border-white/[0.06] bg-[#11181c]/20 px-3 py-2 font-mono text-[9px] sm:grid-cols-[150px_1fr_auto] sm:items-start sm:gap-3"
                  >
                    <time
                      dateTime={entry.timestamp}
                      className="text-[#76857F]"
                    >
                      {formatUtcDateTime(entry.timestamp)}
                    </time>
                    <div className="min-w-0">
                      <p className="font-bold text-[#A5B2AC]">{entry.title}</p>
                      <p className="mt-0.5 break-words leading-relaxed text-[#76857F]">
                        {entry.detail}
                      </p>
                    </div>
                    <StatusBadge
                      tone={auditTone(entry.source)}
                      className="justify-self-start sm:justify-self-end"
                    >
                      {entry.source}
                    </StatusBadge>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </>
      )}

      <Modal
        open={dispatchTarget !== null}
        onClose={closeDispatch}
        title={
          dispatchTarget?.kind === "alert"
            ? "Dispatch details"
            : "Dispatch alert to Field Ranger"
        }
        kicker="COMMAND // ESCALATION DISPATCH"
        size="lg"
        footer={
          dispatchTarget?.kind === "alert" ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={closeDispatch}
                className="portal-btn-secondary text-[9px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  switchRole("ranger");
                  router.push(
                    `/portal/ranger?alert=${encodeURIComponent(dispatchTarget.alert.id)}`
                  );
                }}
                className="portal-btn-primary text-[9px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
              >
                Demo switch → Field Verification
                <ArrowUpRight className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-mono text-[8px] leading-relaxed text-[#76857F]">
                Dispatch writes to shared browser state. A duplicate ID is blocked.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={closeDispatch}
                  className="portal-btn-secondary text-[9px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDispatch}
                  className="portal-btn-primary text-[9px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
                >
                  Confirm dispatch
                  <Send className="h-3 w-3" />
                </button>
              </div>
            </div>
          )
        }
      >
        {dispatchTarget && (
          <div className="space-y-4">
            {dispatchTarget.kind === "alert" ? (
              <>
                <div className="border border-white/[0.08] bg-[#11181c]/25 p-3 font-mono text-[10px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="break-all font-bold text-[#EEF2F0]">
                      {dispatchTarget.alert.id}
                    </span>
                    <StatusBadge
                      tone={statusTone(dispatchTarget.alert.status)}
                    >
                      {dispatchTarget.alert.status}
                    </StatusBadge>
                    <StatusBadge tone="demo">Local demo state</StatusBadge>
                  </div>
                  <p className="mt-2 leading-relaxed text-[#C2D5C9]">
                    This alert is already dispatched. Duplicate dispatch is
                    blocked by its stable ID. Open Field Verification to inspect
                    the evidence or record a ground-truth verdict.
                  </p>
                </div>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 font-mono text-[10px] sm:grid-cols-3">
                  <div>
                    <dt className="text-[8px] uppercase tracking-[0.1em] text-[#76857F]">
                      Tile ID
                    </dt>
                    <dd className="mt-0.5 break-all text-[#EEF2F0]">
                      {dispatchTarget.alert.tileId}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[8px] uppercase tracking-[0.1em] text-[#76857F]">
                      Quadrant
                    </dt>
                    <dd className="mt-0.5 text-[#EEF2F0]">
                      {dispatchTarget.alert.quadrant} ·{" "}
                      {QUADRANT_META[dispatchTarget.alert.quadrant].shortLabel}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[8px] uppercase tracking-[0.1em] text-[#76857F]">
                      Assigned officer
                    </dt>
                    <dd className="mt-0.5 text-[#EEF2F0]">
                      {dispatchTarget.alert.assignedOfficer}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[8px] uppercase tracking-[0.1em] text-[#76857F]">
                      T1 → T2
                    </dt>
                    <dd className="mt-0.5 break-words text-[#EEF2F0]">
                      {dispatchTarget.alert.t1Class} →{" "}
                      {dispatchTarget.alert.t2Class}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[8px] uppercase tracking-[0.1em] text-[#76857F]">
                      Dispatched
                    </dt>
                    <dd className="mt-0.5 text-[#EEF2F0]">
                      {formatUtcDateTime(dispatchTarget.alert.timestamp)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[8px] uppercase tracking-[0.1em] text-[#76857F]">
                      Coordinates
                    </dt>
                    <dd className="mt-0.5 text-[#EEF2F0]">
                      {dispatchTarget.alert.lat !== null &&
                      dispatchTarget.alert.lon !== null
                        ? `${dispatchTarget.alert.lat.toFixed(4)}, ${dispatchTarget.alert.lon.toFixed(4)}`
                        : "Not supplied"}
                    </dd>
                  </div>
                  <div className="col-span-2 sm:col-span-3">
                    <dt className="text-[8px] uppercase tracking-[0.1em] text-[#76857F]">
                      Dispatch notes
                    </dt>
                    <dd className="mt-0.5 leading-relaxed text-[#C2D5C9]">
                      {dispatchTarget.alert.dispatchNotes || "No notes."}
                    </dd>
                  </div>
                  <div className="col-span-2 sm:col-span-3">
                    <dt className="text-[8px] uppercase tracking-[0.1em] text-[#76857F]">
                      Analyst evidence
                    </dt>
                    <dd className="mt-0.5 leading-relaxed text-[#C2D5C9]">
                      {dispatchTarget.alert.technicalNotes || "No technical notes."}
                    </dd>
                  </div>
                </dl>
              </>
            ) : (
              <>
                <div className="border border-white/[0.08] bg-[#11181c]/25 p-3 font-mono text-[10px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="break-all font-bold text-[#EEF2F0]">
                      {makeAlertId(
                        dispatchTarget.tileId,
                        dispatchTarget.feature.properties.gap_quadrant
                      )}
                    </span>
                    <StatusBadge
                      tone="warn"
                    >
                      New dispatch
                    </StatusBadge>
                    <StatusBadge tone="static">Gap artifact</StatusBadge>
                  </div>
                  <p className="mt-2 leading-relaxed text-[#C2D5C9]">
                    Tile {dispatchTarget.tileId} ·{" "}
                    {
                      QUADRANT_META[
                        dispatchTarget.feature.properties.gap_quadrant
                      ].label
                    }{" "}
                    · {dispatchTarget.feature.properties.class_T1} →{" "}
                    {dispatchTarget.feature.properties.class_T2}
                  </p>
                </div>

                <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 font-mono text-[10px] sm:grid-cols-3">
                  <div>
                    <dt className="text-[8px] uppercase tracking-[0.1em] text-[#76857F]">
                      Coordinates (lat, lon)
                    </dt>
                    <dd className="mt-0.5 text-[#EEF2F0]">
                      {dispatchTarget.feature.properties.center[1].toFixed(4)},{" "}
                      {dispatchTarget.feature.properties.center[0].toFixed(4)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[8px] uppercase tracking-[0.1em] text-[#76857F]">
                      Sector
                    </dt>
                    <dd className="mt-0.5 text-[#EEF2F0]">
                      {dispatchTarget.sectorLabel ?? "No sector label"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[8px] uppercase tracking-[0.1em] text-[#76857F]">
                      T2 confidence
                    </dt>
                    <dd className="mt-0.5 text-[#EEF2F0]">
                      {(
                        dispatchTarget.feature.properties.conf_T2 * 100
                      ).toFixed(1)}
                      %
                    </dd>
                  </div>
                  <div className="col-span-2 sm:col-span-3">
                    <dt className="text-[8px] uppercase tracking-[0.1em] text-[#76857F]">
                      Hansen GFC status
                    </dt>
                    <dd className="mt-0.5 text-[#EEF2F0]">
                      Loss fraction{" "}
                      {(
                        dispatchTarget.feature.properties.gfw_loss_frac * 100
                      ).toFixed(1)}
                      % ·{" "}
                      {dispatchTarget.feature.properties.gfw_deforestation
                        ? "loss flag"
                        : "no loss flag"}{" "}
                      · NDVI delta not present in the tile artifact.
                    </dd>
                  </div>
                </dl>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="dispatch-officer" className="portal-label">
                      Assign field officer
                    </label>
                    <select
                      id="dispatch-officer"
                      value={officer}
                      onChange={(event) => setOfficer(event.target.value)}
                      className="portal-field"
                    >
                      {OFFICER_OPTIONS.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="dispatch-notes" className="portal-label">
                      Dispatch notes (optional)
                    </label>
                    <textarea
                      id="dispatch-notes"
                      value={dispatchNotes}
                      onChange={(event) => setDispatchNotes(event.target.value)}
                      maxLength={500}
                      rows={3}
                      className="portal-field resize-y"
                      placeholder="Access route, verification priority or safety note..."
                    />
                  </div>
                </div>

                {dispatchError && (
                  <div
                    role="alert"
                    className="border border-[#D46A4C]/40 bg-[#D46A4C]/[0.07] px-3 py-2 font-mono text-[10px] leading-relaxed text-[#EBB8A8]"
                  >
                    {dispatchError}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
