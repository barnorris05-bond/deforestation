"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import { CheckCircle2, Send, X } from "lucide-react";
import EmptyState from "@/components/portal/EmptyState";
import ErrorState from "@/components/portal/ErrorState";
import LoadingState from "@/components/portal/LoadingState";
import SectionHeader from "@/components/portal/SectionHeader";
import StatusBadge from "@/components/portal/StatusBadge";
import SpatialViewport from "@/components/portal/ranger/SpatialViewport";
import { getJson } from "@/lib/apiClient";
import {
  computeVerificationGauge,
  getFeatureKey,
} from "@/lib/analytics";
import {
  FIELD_VERDICT_LABELS,
  FIELD_VERDICT_OPTIONS,
  OFFICER_OPTIONS,
  QUADRANT_META,
  ROLES,
  formatNumber,
  formatPercent,
  formatUtcDateTime,
} from "@/lib/portalData";
import { hasPermission } from "@/lib/permissions";
import { useOperationalState } from "@/lib/useOperationalState";
import { usePortalAuth } from "@/state/portalAuth";
import {
  describeApiError,
  validateFeatureCollection,
} from "@/lib/validation";
import type {
  FieldVerdictCode,
  PortalAlert,
} from "@/types/alerts";
import type {
  GapFeature,
  GapFeatureCollection,
} from "@/types/gapAnalysis";

type InboxFilter = "ALL" | "PENDING" | "VERIFIED";

interface QueryNotice {
  tone: "info" | "warn";
  text: string;
}

interface ToastMessage {
  tone: "ok" | "warn";
  text: string;
}

function alertFeatureKey(alert: PortalAlert): string | null {
  return alert.tileId.startsWith("tile-") ? alert.tileId.slice(5) : null;
}

function hasPlottableCoordinates(alert: PortalAlert): boolean {
  return (
    typeof alert.lat === "number" &&
    Number.isFinite(alert.lat) &&
    typeof alert.lon === "number" &&
    Number.isFinite(alert.lon) &&
    Math.abs(alert.lat) <= 90 &&
    Math.abs(alert.lon) <= 180
  );
}

function alertTone(alert: PortalAlert): "ok" | "warn" | "static" {
  if (alert.status === "VERIFIED") return "ok";
  if (alert.status === "DISPATCHED") return "warn";
  return "static";
}

function VerificationRing({
  total,
  verified,
  pending,
  rate,
}: {
  total: number;
  verified: number;
  pending: number;
  rate: number;
}) {
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const clamped = total > 0 ? Math.max(0, Math.min(1, rate)) : 0;
  const offset = circumference * (1 - clamped);
  const percentLabel = total > 0 ? `${(clamped * 100).toFixed(1)}%` : "—";
  return (
    <div className="flex items-center gap-4">
      <div className="relative h-[104px] w-[104px] shrink-0">
        <svg
          viewBox="0 0 96 96"
          className="h-full w-full"
          role="img"
          aria-label={
            total > 0
              ? `Field verification gauge: ${verified} of ${total} alerts verified (${percentLabel}); ${pending} pending.`
              : "Field verification gauge: no dispatched alerts yet."
          }
        >
          <circle
            cx="48"
            cy="48"
            r={radius}
            fill="none"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth="7"
          />
          <circle
            cx="48"
            cy="48"
            r={radius}
            fill="none"
            stroke="#85B294"
            strokeWidth="7"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            transform="rotate(-90 48 48)"
            className="transition-[stroke-dashoffset] duration-700 motion-reduce:transition-none"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-mono text-[17px] font-bold leading-none text-[#EEF2F0]">
            {percentLabel}
          </span>
          <span className="mt-1 font-mono text-[7px] font-bold uppercase tracking-[0.11em] text-[#76857F]">
            VERIFIED
          </span>
        </div>
      </div>
      <dl className="grid min-w-0 flex-1 grid-cols-3 gap-2 font-mono">
        <div>
          <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
            Total
          </dt>
          <dd className="mt-0.5 text-[16px] font-bold leading-none text-[#EEF2F0]">
            {total}
          </dd>
        </div>
        <div>
          <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
            Verified
          </dt>
          <dd className="mt-0.5 text-[16px] font-bold leading-none text-[#A5B2AC]">
            {verified}
          </dd>
        </div>
        <div>
          <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
            Pending
          </dt>
          <dd className="mt-0.5 text-[16px] font-bold leading-none text-[#E0C08A]">
            {pending}
          </dd>
        </div>
      </dl>
    </div>
  );
}

export default function RangerWorkspace({
  initialAlertId,
}: {
  initialAlertId: string | null;
}) {
  const { session } = usePortalAuth();
  const canVerifyAlerts = hasPermission(session?.roleId, "verify_alerts");
  const { state, submitFieldVerdict } = useOperationalState();
  const alerts = state.dispatchedAlerts;

  const [collection, setCollection] = useState<GapFeatureCollection | null>(
    null
  );
  const [collectionLoading, setCollectionLoading] = useState(true);
  const [collectionError, setCollectionError] = useState<string | null>(null);

  const [selectedAlertId, setSelectedAlertId] = useState<string | null>(null);
  const [selectedFeatureId, setSelectedFeatureId] = useState<string | null>(
    null
  );
  const [queryNotice, setQueryNotice] = useState<QueryNotice | null>(null);
  const [inboxFilter, setInboxFilter] = useState<InboxFilter>("ALL");

  const [fieldVerdict, setFieldVerdict] = useState<FieldVerdictCode | null>(
    null
  );
  const [notes, setNotes] = useState("");
  const [officer, setOfficer] = useState<string>(ROLES.ranger.user);
  const [formError, setFormError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const requestIdRef = useRef(0);
  const initialAlertHandledRef = useRef(false);

  const loadCollection = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setCollectionLoading(true);
    setCollectionError(null);
    try {
      const data = await getJson("/data/api/quadrants_sample.geojson", {
        validate: validateFeatureCollection,
        timeoutMs: 9000,
      });
      if (requestId !== requestIdRef.current) return;
      setCollection(data);
    } catch (error) {
      if (requestId !== requestIdRef.current) return;
      setCollection(null);
      setCollectionError(describeApiError(error));
    } finally {
      if (requestId === requestIdRef.current) setCollectionLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCollection();
    return () => {
      requestIdRef.current += 1;
    };
  }, [loadCollection]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 7000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const resetFormForAlert = useCallback((alert: PortalAlert) => {
    setFieldVerdict(null);
    setNotes("");
    setOfficer(
      alert.assignedOfficer && alert.assignedOfficer !== "Unassigned"
        ? alert.assignedOfficer
        : ROLES.ranger.user
    );
    setFormError(null);
  }, []);

  const selectAlert = useCallback(
    (alert: PortalAlert) => {
      setSelectedAlertId(alert.id);
      const key = alertFeatureKey(alert);
      setSelectedFeatureId(key);
      setQueryNotice(null);
      resetFormForAlert(alert);
    },
    [resetFormForAlert]
  );

  useEffect(() => {
    if (initialAlertHandledRef.current) return;
    if (!initialAlertId) {
      initialAlertHandledRef.current = true;
      return;
    }
    const match = alerts.find((alert) => alert.id === initialAlertId);
    if (match) {
      initialAlertHandledRef.current = true;
      selectAlert(match);
      return;
    }
    const timer = window.setTimeout(() => {
      if (initialAlertHandledRef.current) return;
      initialAlertHandledRef.current = true;
      setQueryNotice({
        tone: "warn",
        text: `Alert "${initialAlertId}" was not found in this browser's local alert store. It may have been dispatched in another browser profile, or not dispatched yet.`,
      });
    }, 450);
    return () => window.clearTimeout(timer);
  }, [alerts, initialAlertId, selectAlert]);

  const selectedAlert = useMemo(
    () => alerts.find((alert) => alert.id === selectedAlertId) ?? null,
    [alerts, selectedAlertId]
  );

  const selectedFeature = useMemo(() => {
    if (!collection || !selectedFeatureId) return null;
    return (
      collection.features.find(
        (feature) =>
          feature &&
          feature.properties &&
          getFeatureKey(feature) === selectedFeatureId
      ) ?? null
    );
  }, [collection, selectedFeatureId]);

  const sortedAlerts = useMemo(() => {
    const timeOf = (alert: PortalAlert) => {
      const time = new Date(alert.timestamp).getTime();
      return Number.isFinite(time) ? time : 0;
    };
    return [...alerts].sort((a, b) => timeOf(b) - timeOf(a));
  }, [alerts]);

  const filteredAlerts = useMemo(() => {
    return sortedAlerts.filter((alert) => {
      if (inboxFilter === "VERIFIED") return alert.status === "VERIFIED";
      if (inboxFilter === "PENDING") return alert.status !== "VERIFIED";
      return true;
    });
  }, [inboxFilter, sortedAlerts]);

  const gauge = useMemo(() => computeVerificationGauge(alerts), [alerts]);
  const unplottedCount = alerts.filter(
    (alert) => !hasPlottableCoordinates(alert)
  ).length;
  const pendingCount = alerts.filter(
    (alert) => alert.status !== "VERIFIED"
  ).length;
  const verifiedCount = alerts.filter(
    (alert) => alert.status === "VERIFIED"
  ).length;

  const handleSelectFeature = (feature: GapFeature) => {
    const key = getFeatureKey(feature);
    setSelectedFeatureId(key);
    setQueryNotice(null);
    const matching = alerts.find((alert) => alert.tileId === `tile-${key}`);
    if (matching) {
      setSelectedAlertId(matching.id);
      resetFormForAlert(matching);
    } else {
      setSelectedAlertId(null);
      setFieldVerdict(null);
      setNotes("");
      setOfficer(ROLES.ranger.user);
      setFormError(null);
    }
  };

  const handleSelectAlertFromMap = (alert: PortalAlert) => {
    selectAlert(alert);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedAlert) return;
    setFormError(null);
    if (!canVerifyAlerts) {
      setFormError("Your active role lacks verify_alerts permission.");
      return;
    }
    if (selectedAlert.status === "VERIFIED") {
      setFormError(
        "This alert already has a recorded field verification. It is read-only."
      );
      return;
    }
    if (!fieldVerdict) {
      setFormError("Select a field verdict before submitting.");
      return;
    }
    if (!officer.trim()) {
      setFormError("Enter the verifying officer name.");
      return;
    }
    const result = submitFieldVerdict({
      alertId: selectedAlert.id,
      verdict: fieldVerdict,
      notes: notes.trim(),
      officer: officer.trim(),
    });
    if (!result.ok) {
      if (result.reason === "duplicate") {
        setFormError(
          "A field verdict already exists for this alert. Duplicate verification is blocked."
        );
      } else if (result.reason === "not_found") {
        setFormError(
          "This alert is no longer in the local alert store. Select it again from the inbox."
        );
      } else if (result.reason === "storage") {
        setFormError(
          "Browser storage is unavailable. The field verdict was not saved."
        );
      } else {
        setFormError(
          "The verification record is incomplete. Choose a verdict and officer."
        );
      }
      return;
    }
    setToast({
      tone: "ok",
      text: `Field verdict recorded for ${selectedAlert.id}: ${
        FIELD_VERDICT_LABELS[fieldVerdict]
      }. Shared browser state now shows this alert as VERIFIED.`,
    });
    setFieldVerdict(null);
    setNotes("");
    setFormError(null);
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        kicker="FIELD CONSERVATION OFFICER // GROUND TRUTH"
        title="Field Verification Desk"
        description="Locate dispatched alerts on the real 225-tile gap GeoJSON, inspect the evidence record and record a ground-truth field verdict. Alerts and verifications are shared browser-local demo state."
        action={
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge tone="static">Static GeoJSON</StatusBadge>
            <StatusBadge tone="demo">Local demo alerts</StatusBadge>
          </div>
        }
      />

      <div className="grid gap-4 xl:grid-cols-12">
        <aside className="min-w-0 space-y-4 xl:col-span-3">
          <section className="portal-panel p-4">
            <SectionHeader
              kicker="VERIFICATION GAUGE"
              title="Field coverage"
              description="Verified alerts divided by all dispatched alerts in this browser."
            />
            <div className="mt-3">
              <VerificationRing
                total={gauge.total}
                verified={gauge.verified}
                pending={gauge.pending}
                rate={gauge.rate}
              />
            </div>
            <p className="mt-3 border-t border-white/[0.07] pt-2.5 font-mono text-[8px] leading-relaxed text-[#76857F]">
              The gauge counts records in{" "}
              <code className="text-[#C2D5C9]">
                canopy_portal_operational_v1
              </code>{" "}
              in this browser profile. It is not a national verification rate.
            </p>
          </section>

          <section className="portal-panel p-4">
            <SectionHeader
              id="inbox-heading"
              kicker="ALERT INBOX"
              title="Dispatched alerts"
              description="Newest first. Select an alert to focus the map and open its verification record."
            />
            <div
              className="mt-3 flex flex-wrap items-center gap-1"
              role="group"
              aria-label="Filter alert inbox"
            >
              {(
                [
                  { id: "ALL", label: "All", count: alerts.length },
                  { id: "PENDING", label: "Pending", count: pendingCount },
                  {
                    id: "VERIFIED",
                    label: "Verified",
                    count: verifiedCount,
                  },
                ] as const
              ).map((item) => {
                const active = inboxFilter === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setInboxFilter(item.id)}
                    aria-pressed={active}
                    className={`border px-2.5 py-1 font-mono text-[9px] font-bold uppercase tracking-[0.09em] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294] ${
                      active
                        ? "border-[#85B294]/55 bg-[#85B294]/[0.08] text-[#A5B2AC]"
                        : "border-white/10 text-[#76857F] hover:border-white/25 hover:text-[#EEF2F0]"
                    }`}
                  >
                    {item.label}
                    <span className="ml-1 text-[8px] text-[#76857F]">
                      {item.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {alerts.length === 0 ? (
              <div className="mt-3">
                <EmptyState
                  title="No dispatched alerts"
                  message="Escalate a tile from Forest Command or dispatch an analyst verdict from the Analyst Lab. New alerts appear here immediately."
                  action={
                    <span className="mt-1 flex flex-wrap justify-center gap-2">
                      <Link
                        href="/portal/command"
                        className="border border-white/15 px-2.5 py-1.5 font-mono text-[9px] font-bold uppercase tracking-[0.09em] text-[#A5B2AC] transition-colors hover:border-[#85B294]/45 hover:text-[#85B294] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
                      >
                        Open Command Center
                      </Link>
                      <Link
                        href="/portal/analyst"
                        className="border border-white/15 px-2.5 py-1.5 font-mono text-[9px] font-bold uppercase tracking-[0.09em] text-[#A5B2AC] transition-colors hover:border-[#85B294]/45 hover:text-[#85B294] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
                      >
                        Open Analyst Lab
                      </Link>
                    </span>
                  }
                />
              </div>
            ) : filteredAlerts.length === 0 ? (
              <div className="mt-3">
                <EmptyState
                  title="No alerts in this filter"
                  message="Switch the inbox filter to see the other dispatched alerts."
                />
              </div>
            ) : (
              <ul className="mt-3 max-h-[460px] space-y-2 overflow-y-auto pr-1">
                {filteredAlerts.map((alert) => {
                  const active =
                    selectedAlertId === alert.id &&
                    alert.status !== undefined &&
                    selectedAlert !== null;
                  return (
                    <li key={alert.id}>
                      <button
                        type="button"
                        onClick={() => selectAlert(alert)}
                        aria-pressed={active}
                        className={`w-full border p-2.5 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294] ${
                          active
                            ? "border-[#85B294]/55 bg-[#85B294]/[0.06]"
                            : "border-white/[0.08] bg-[#11181c]/20 hover:border-white/25"
                        }`}
                      >
                        <span className="flex flex-wrap items-start justify-between gap-1.5">
                          <span className="break-all font-mono text-[9.5px] font-bold text-[#EEF2F0]">
                            {alert.id}
                          </span>
                          <StatusBadge tone={alertTone(alert)} dot>
                            {alert.status}
                          </StatusBadge>
                        </span>
                        <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <span
                            className="border px-1.5 py-0.5 font-mono text-[8px] font-bold uppercase tracking-[0.08em]"
                            style={{
                              color: QUADRANT_META[alert.quadrant].color,
                              borderColor: `${QUADRANT_META[alert.quadrant].color}55`,
                              backgroundColor: `${QUADRANT_META[alert.quadrant].color}12`,
                            }}
                          >
                            {alert.quadrant} ·{" "}
                            {QUADRANT_META[alert.quadrant].shortLabel}
                          </span>
                        </span>
                        <span className="mt-1.5 block break-words font-mono text-[9px] text-[#C2D5C9]">
                          {alert.t1Class} → {alert.t2Class}
                        </span>
                        <span className="mt-1 block break-words font-mono text-[8px] text-[#76857F]">
                          {alert.assignedOfficer} · {alert.sourceLabel} ·{" "}
                          {formatUtcDateTime(alert.timestamp)}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </aside>

        <div className="min-w-0 space-y-4 xl:col-span-9">
          <section className="portal-panel min-w-0 p-4">
            <SectionHeader
              id="spatial-viewport-heading"
              kicker="SPATIAL VIEWPORT"
              title="Tile grid and alert positions"
              description="Native SVG coordinate viewport of the 15×15 sample tile grid. Click a tile polygon or an alert marker to inspect it. Filter by quadrant and zoom up to 6×."
              action={
                <StatusBadge
                  tone={collection ? "static" : collectionError ? "error" : "muted"}
                >
                  {collection
                    ? `${collection.features.length} features`
                    : collectionError
                      ? "Unavailable"
                      : "Loading"}
                </StatusBadge>
              }
            />
            <div className="mt-3">
              {collectionLoading ? (
                <LoadingState message="Loading tile GeoJSON..." />
              ) : collectionError ? (
                <ErrorState
                  message={`The tile GeoJSON could not be loaded: ${collectionError}`}
                  onRetry={() => void loadCollection()}
                />
              ) : collection ? (
                <SpatialViewport
                  collection={collection}
                  alerts={alerts}
                  selectedFeatureId={selectedFeatureId}
                  selectedAlertId={selectedAlertId}
                  onSelectFeature={handleSelectFeature}
                  onSelectAlert={handleSelectAlertFromMap}
                />
              ) : (
                <EmptyState
                  title="No tile geometry"
                  message="The tile GeoJSON returned no usable collection."
                />
              )}
            </div>
            {alerts.length > 0 && unplottedCount > 0 && (
              <p className="mt-3 border-l-2 border-[#D4A359]/55 bg-[#D4A359]/[0.04] px-3 py-2 font-mono text-[9px] leading-relaxed text-[#A8B2AC]">
                {unplottedCount} of {alerts.length} dispatched alerts carry no
                coordinates from their source (Analyst Lab patches omit
                coordinates). They are not plotted on the map and remain
                selectable from the alert inbox.
              </p>
            )}
          </section>

          <section className="portal-panel min-w-0 p-4">
            <SectionHeader
              id="verification-record-heading"
              kicker="VERIFICATION RECORD"
              title={
                selectedAlert
                  ? "Alert detail and ground-truth form"
                  : selectedFeature
                    ? "Tile detail"
                    : "Alert detail"
              }
              description="Inspect the full evidence record, then record one ground-truth field verdict. A verified alert becomes read-only."
              action={
                selectedAlert ? (
                  <StatusBadge tone={alertTone(selectedAlert)} dot>
                    {selectedAlert.status}
                  </StatusBadge>
                ) : selectedFeature ? (
                  <StatusBadge tone="static">Unescalated tile</StatusBadge>
                ) : (
                  <StatusBadge tone="muted">No selection</StatusBadge>
                )
              }
            />

            {queryNotice && (
              <div
                role="status"
                className={`mt-3 flex items-start justify-between gap-2 border px-3 py-2 font-mono text-[9px] leading-relaxed ${
                  queryNotice.tone === "warn"
                    ? "border-[#D4A359]/35 bg-[#D4A359]/[0.05] text-[#E0C08A]"
                    : "border-[#8FA3AD]/30 bg-[#8FA3AD]/[0.05] text-[#BCCAC4]"
                }`}
              >
                <span>{queryNotice.text}</span>
                <button
                  type="button"
                  onClick={() => setQueryNotice(null)}
                  aria-label="Dismiss alert notice"
                  className="shrink-0 text-[#76857F] hover:text-[#EEF2F0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {selectedAlert ? (
              <div className="mt-4 grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
                <div className="min-w-0 border border-white/[0.08] bg-[#11181c]/20 p-3">
                  <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
                    <span
                      className="border px-2 py-0.5 font-mono text-[8px] font-bold uppercase tracking-[0.08em]"
                      style={{
                        color: QUADRANT_META[selectedAlert.quadrant].color,
                        borderColor: `${QUADRANT_META[selectedAlert.quadrant].color}55`,
                        backgroundColor: `${QUADRANT_META[selectedAlert.quadrant].color}12`,
                      }}
                    >
                      {selectedAlert.quadrant} ·{" "}
                      {QUADRANT_META[selectedAlert.quadrant].label}
                    </span>
                    <StatusBadge
                      tone={
                        selectedAlert.source === "analyst-lab"
                          ? "static"
                          : "muted"
                      }
                    >
                      {selectedAlert.source === "analyst-lab"
                        ? "Analyst Lab verdict"
                        : "Command escalation"}
                    </StatusBadge>
                  </div>
                  <p className="telemetry-kicker mb-2 text-[#76857F]">
                    ALERT RECORD
                  </p>
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 font-mono text-[10px]">
                    <div className="col-span-2">
                      <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                        Alert ID
                      </dt>
                      <dd className="mt-0.5 break-all font-bold text-[#EEF2F0]">
                        {selectedAlert.id}
                      </dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                        Tile / evidence key
                      </dt>
                      <dd className="mt-0.5 break-all text-[#A5B2AC]">
                        {selectedAlert.tileId}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                        T1 class
                      </dt>
                      <dd className="mt-0.5 break-words text-[#EEF2F0]">
                        {selectedAlert.t1Class}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                        T2 class
                      </dt>
                      <dd className="mt-0.5 break-words text-[#EEF2F0]">
                        {selectedAlert.t2Class}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                        Confidence
                      </dt>
                      <dd className="mt-0.5 text-[#A5B2AC]">
                        {selectedAlert.confidence !== null
                          ? formatPercent(selectedAlert.confidence)
                          : "Not supplied"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                        NDVI delta
                      </dt>
                      <dd className="mt-0.5 text-[#E0C08A]">
                        {selectedAlert.ndviDelta !== null
                          ? selectedAlert.ndviDelta.toFixed(4)
                          : "Not supplied"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                        Coordinates (lat, lon)
                      </dt>
                      <dd className="mt-0.5 break-words text-[#A5B2AC]">
                        {hasPlottableCoordinates(selectedAlert) &&
                        selectedAlert.lat !== null &&
                        selectedAlert.lon !== null
                          ? `${selectedAlert.lat.toFixed(5)}, ${selectedAlert.lon.toFixed(5)}`
                          : "Not supplied by source"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                        Assigned officer
                      </dt>
                      <dd className="mt-0.5 break-words text-[#A5B2AC]">
                        {selectedAlert.assignedOfficer}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                        Analyst verdict
                      </dt>
                      <dd className="mt-0.5 text-[#A5B2AC]">
                        {selectedAlert.analystVerdict
                          ? `${selectedAlert.analystVerdict} · ${
                              QUADRANT_META[selectedAlert.analystVerdict]
                                .shortLabel
                            }`
                          : "Not set (Command escalation)"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                        Dispatched at
                      </dt>
                      <dd className="mt-0.5 text-[#A5B2AC]">
                        {formatUtcDateTime(selectedAlert.timestamp)}
                      </dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                        Hansen GFC status
                      </dt>
                      <dd className="mt-0.5 break-words text-[#E0C08A]">
                        {selectedAlert.hansenStatus}
                      </dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                        Source
                      </dt>
                      <dd className="mt-0.5 break-words text-[#A5B2AC]">
                        {selectedAlert.sourceLabel}
                      </dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                        Technical notes
                      </dt>
                      <dd className="mt-0.5 whitespace-pre-wrap break-words leading-relaxed text-[#C2D5C9]">
                        {selectedAlert.technicalNotes || "No technical notes."}
                      </dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                        Dispatch notes
                      </dt>
                      <dd className="mt-0.5 whitespace-pre-wrap break-words leading-relaxed text-[#C2D5C9]">
                        {selectedAlert.dispatchNotes || "No dispatch notes."}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="min-w-0">
                  {selectedAlert.status === "VERIFIED" &&
                  selectedAlert.fieldVerification ? (
                    <div className="border border-[#85B294]/35 bg-[#85B294]/[0.045] p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="telemetry-kicker text-[#A5B2AC]">
                          FIELD VERIFICATION RECORD
                        </p>
                        <StatusBadge tone="ok" dot>
                          Verified · read-only
                        </StatusBadge>
                      </div>
                      <dl className="mt-3 space-y-2.5 font-mono text-[10px]">
                        <div>
                          <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                            Field verdict
                          </dt>
                          <dd className="mt-0.5 break-words text-[14px] font-bold text-[#EEF2F0]">
                            {
                              FIELD_VERDICT_LABELS[
                                selectedAlert.fieldVerification.verdict
                              ]
                            }
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                            Verifying officer
                          </dt>
                          <dd className="mt-0.5 text-[#A5B2AC]">
                            {selectedAlert.fieldVerification.officer}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                            Verified at
                          </dt>
                          <dd className="mt-0.5 text-[#A5B2AC]">
                            {formatUtcDateTime(
                              selectedAlert.fieldVerification.verifiedAt
                            )}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                            Field notes
                          </dt>
                          <dd className="mt-0.5 whitespace-pre-wrap break-words leading-relaxed text-[#C2D5C9]">
                            {selectedAlert.fieldVerification.notes ||
                              "No field notes."}
                          </dd>
                        </div>
                      </dl>
                      <p className="mt-3 border-t border-white/[0.08] pt-2.5 font-mono text-[9px] leading-relaxed text-[#76857F]">
                        This alert is verified. The record is read-only and
                        cannot be submitted again. It stays in this browser
                        profile and syncs across tabs.
                      </p>
                    </div>
                  ) : selectedAlert.status === "VERIFIED" ? (
                    <div
                      role="alert"
                      className="border border-[#D4A359]/40 bg-[#D4A359]/[0.06] p-3 font-mono text-[10px] leading-relaxed text-[#E0C08A]"
                    >
                      This alert is marked VERIFIED, but the stored verification
                      record is missing or malformed. The form is locked to avoid
                      a duplicate or inconsistent submission.
                    </div>
                  ) : (
                    <form
                      onSubmit={handleSubmit}
                      noValidate
                      className="border border-white/[0.08] bg-[#11181c]/20 p-3"
                    >
                      <p className="telemetry-kicker text-[#D4A359]">
                        RECORD GROUND-TRUTH VERDICT
                      </p>
                      <p className="mt-1.5 font-mono text-[9px] leading-relaxed text-[#76857F]">
                        This records an operator-entered field observation for
                        this demo alert. It does not read sensors or contact a
                        server.
                      </p>

                      <fieldset className="mt-3">
                        <legend className="portal-label">
                          Field verdict
                        </legend>
                        <div className="space-y-1.5">
                          {FIELD_VERDICT_OPTIONS.map((option) => {
                            const active = fieldVerdict === option.code;
                            return (
                              <label
                                key={option.code}
                                className={`flex cursor-pointer items-start gap-2 border p-2.5 transition-colors ${
                                  active
                                    ? "border-white/35 bg-white/[0.05]"
                                    : "border-white/[0.08] bg-[#11181c]/20 hover:border-white/25"
                                }`}
                              >
                                <input
                                  type="radio"
                                  name="field-verdict"
                                  value={option.code}
                                  checked={active}
                                  onChange={() => {
                                    setFieldVerdict(option.code);
                                    setFormError(null);
                                  }}
                                  className="mt-0.5 accent-[#85B294]"
                                />
                                <span className="min-w-0">
                                  <span className="block font-mono text-[10px] font-bold text-[#EEF2F0]">
                                    {option.label}
                                  </span>
                                  <span className="mt-0.5 block font-mono text-[9px] leading-relaxed text-[#76857F]">
                                    {option.description}
                                  </span>
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </fieldset>

                      <div className="mt-3">
                        <label htmlFor="ranger-officer" className="portal-label">
                          Verifying officer
                        </label>
                        <input
                          id="ranger-officer"
                          type="text"
                          value={officer}
                          onChange={(event) => setOfficer(event.target.value)}
                          list="ranger-officer-options"
                          maxLength={80}
                          autoComplete="off"
                          className="portal-field"
                        />
                        <datalist id="ranger-officer-options">
                          {OFFICER_OPTIONS.filter(
                            (name) => name !== "Unassigned"
                          ).map((name) => (
                            <option key={name} value={name} />
                          ))}
                        </datalist>
                      </div>

                      <div className="mt-3">
                        <label htmlFor="ranger-notes" className="portal-label">
                          Field notes (optional)
                        </label>
                        <textarea
                          id="ranger-notes"
                          value={notes}
                          onChange={(event) => setNotes(event.target.value)}
                          maxLength={600}
                          rows={3}
                          className="portal-field resize-y"
                          placeholder="Ground observation, access notes, follow-up..."
                        />
                      </div>

                      {formError && (
                        <div
                          role="alert"
                          className="mt-3 border border-[#D46A4C]/40 bg-[#D46A4C]/[0.07] px-3 py-2 font-mono text-[10px] leading-relaxed text-[#EBB8A8]"
                        >
                          {formError}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={!fieldVerdict}
                        className="portal-btn-primary mt-3 w-full text-[10px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Submit field verdict
                      </button>
                      <p className="mt-2 font-mono text-[8px] leading-relaxed text-[#76857F]">
                        One verification per alert. The alert becomes VERIFIED
                        immediately in Forest Command and in this inbox, and
                        the record cannot be edited.
                      </p>
                    </form>
                  )}
                </div>
              </div>
            ) : selectedFeature ? (
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <div className="min-w-0 border border-white/[0.08] bg-[#11181c]/20 p-3">
                  <p className="telemetry-kicker mb-2 text-[#76857F]">
                    TILE FEATURE · STATIC GAP ARTIFACT
                  </p>
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 font-mono text-[10px]">
                    <div className="col-span-2">
                      <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                        Tile key
                      </dt>
                      <dd className="mt-0.5 break-all font-bold text-[#EEF2F0]">
                        tile-{getFeatureKey(selectedFeature)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                        Grid position
                      </dt>
                      <dd className="mt-0.5 text-[#A5B2AC]">
                        row {selectedFeature.properties.row}, col{" "}
                        {selectedFeature.properties.col}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                        GFW gap quadrant
                      </dt>
                      <dd
                        className="mt-0.5 font-bold"
                        style={{
                          color:
                            QUADRANT_META[
                              selectedFeature.properties.gap_quadrant
                            ].color,
                        }}
                      >
                        {selectedFeature.properties.gap_quadrant} ·{" "}
                        {
                          QUADRANT_META[
                            selectedFeature.properties.gap_quadrant
                          ].shortLabel
                        }
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                        T1 class
                      </dt>
                      <dd className="mt-0.5 break-words text-[#EEF2F0]">
                        {selectedFeature.properties.class_T1}{" "}
                        <span className="text-[#76857F]">
                          ({formatPercent(selectedFeature.properties.conf_T1)})
                        </span>
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                        T2 class
                      </dt>
                      <dd className="mt-0.5 break-words text-[#EEF2F0]">
                        {selectedFeature.properties.class_T2}{" "}
                        <span className="text-[#76857F]">
                          ({formatPercent(selectedFeature.properties.conf_T2)})
                        </span>
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                        DL change score
                      </dt>
                      <dd className="mt-0.5 text-[#A5B2AC]">
                        {selectedFeature.properties.dl_defor_score.toFixed(4)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                        GFW loss fraction
                      </dt>
                      <dd className="mt-0.5 text-[#A5B2AC]">
                        {formatPercent(
                          selectedFeature.properties.gfw_loss_frac
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                        DL deforestation flag
                      </dt>
                      <dd className="mt-0.5 text-[#A5B2AC]">
                        {selectedFeature.properties.dl_deforestation
                          ? "Flagged"
                          : "Not flagged"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                        GFW deforestation flag
                      </dt>
                      <dd className="mt-0.5 text-[#A5B2AC]">
                        {selectedFeature.properties.gfw_deforestation
                          ? "Loss flagged"
                          : "No loss flag"}
                      </dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                        Change category
                      </dt>
                      <dd className="mt-0.5 break-words text-[#A5B2AC]">
                        {selectedFeature.properties.change_category}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                        Tile center (lon, lat)
                      </dt>
                      <dd className="mt-0.5 break-words text-[#A5B2AC]">
                        {selectedFeature.properties.center[0].toFixed(5)},{" "}
                        {selectedFeature.properties.center[1].toFixed(5)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                        Area
                      </dt>
                      <dd className="mt-0.5 text-[#A5B2AC]">
                        {formatNumber(
                          selectedFeature.properties.area_hectares,
                          2
                        )}{" "}
                        ha
                      </dd>
                    </div>
                  </dl>
                  <p className="mt-3 border-t border-white/[0.07] pt-2.5 font-mono text-[8px] leading-relaxed text-[#76857F]">
                    NDVI delta is not present in the gap GeoJSON and is not
                    shown. Feature geometry is from the sample gap artifact, not
                    a live GFW tile.
                  </p>
                </div>

                <div className="flex min-h-[200px] flex-col items-center justify-center gap-2 border border-dashed border-white/12 bg-[#11181c]/20 p-5 text-center">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[#A5B2AC]">
                    No dispatched alert for this tile
                  </p>
                  <p className="max-w-sm font-mono text-[9px] leading-relaxed text-[#76857F]">
                    Field verification is enabled after a tile is escalated to
                    the shared alert queue. Open Forest Command to review the
                    tile and dispatch it, or pick an existing alert in the
                    inbox.
                  </p>
                  <Link
                    href="/portal/command"
                    className="mt-1 border border-white/15 px-3 py-1.5 font-mono text-[9px] font-bold uppercase tracking-[0.09em] text-[#A5B2AC] transition-colors hover:border-[#85B294]/45 hover:text-[#85B294] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
                  >
                    Open Forest Command
                  </Link>
                </div>
              </div>
            ) : (
              <div className="mt-4">
                <EmptyState
                  title="Nothing selected"
                  message={
                    alerts.length > 0
                      ? "Choose an alert in the inbox or click an alert marker on the viewport. You can also click any tile polygon to inspect its gap feature."
                      : "The alert inbox is empty. Escalate a tile from Forest Command or dispatch an analyst verdict from the Analyst Lab, then select it here. You can still click a tile on the viewport to inspect the static gap feature."
                  }
                />
              </div>
            )}
          </section>
        </div>
      </div>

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
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#85B294]" />
          <span className="flex-1">{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss confirmation"
            className="shrink-0 text-[#76857F] hover:text-[#EEF2F0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
