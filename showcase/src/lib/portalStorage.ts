import { OPERATIONAL_STORAGE_KEY } from "@/lib/portalData";
import { isRecord, isString } from "@/lib/validation";
import type {
  AlertSource,
  AlertStatus,
  AnalystVerdictCode,
  DispatchAlertInput,
  DispatchResult,
  FieldVerdict,
  FieldVerdictCode,
  FieldVerdictInput,
  OperationalState,
  PortalAlert,
  VerdictResult,
} from "@/types/alerts";
import type { QuadrantId } from "@/types/gapAnalysis";

export const EMPTY_OPERATIONAL_STATE: OperationalState = {
  version: 1,
  dispatchedAlerts: [],
  fieldVerdicts: [],
};

const OPERATIONAL_EVENT = "canopy-portal-operational-updated";

type Listener = () => void;

const listeners = new Set<Listener>();
let windowListenersAttached = false;
let cachedRaw: string | null = null;
let cachedState: OperationalState = EMPTY_OPERATIONAL_STATE;

const STATUS_VALUES: readonly AlertStatus[] = [
  "DETECTED",
  "DISPATCHED",
  "VERIFIED",
];

/**
 * Valid shared alert status lifecycle transitions.
 * Prevents arbitrary state jumps (e.g. re-verifying or downgrading VERIFIED alerts).
 */
export const ALLOWED_STATUS_TRANSITIONS: Record<
  AlertStatus,
  readonly AlertStatus[]
> = {
  DETECTED: ["DISPATCHED"],
  DISPATCHED: ["VERIFIED"],
  VERIFIED: [],
};

export function canTransitionAlertStatus(
  from: AlertStatus,
  to: AlertStatus
): boolean {
  return ALLOWED_STATUS_TRANSITIONS[from].includes(to);
}
const SOURCE_VALUES: readonly AlertSource[] = ["analyst-lab", "command-queue"];
const FIELD_VERDICT_VALUES: readonly FieldVerdictCode[] = [
  "illegal_logging",
  "agricultural_encroachment",
  "natural_disturbance",
  "false_alarm",
];
const ANALYST_VERDICT_VALUES: readonly AnalystVerdictCode[] = [
  "Q1",
  "Q2",
  "Q3",
];

function isQuadrant(value: unknown): value is QuadrantId {
  return value === "Q1" || value === "Q2" || value === "Q3" || value === "Q4";
}

function parseFieldVerdict(value: unknown): FieldVerdict | null {
  if (!isRecord(value)) return null;
  if (
    !isString(value.alertId) ||
    !isString(value.notes) ||
    !isString(value.officer) ||
    !isString(value.verifiedAt) ||
    !FIELD_VERDICT_VALUES.includes(value.verdict as FieldVerdictCode)
  ) {
    return null;
  }
  return {
    alertId: value.alertId,
    verdict: value.verdict as FieldVerdictCode,
    notes: value.notes,
    officer: value.officer,
    verifiedAt: value.verifiedAt,
  };
}

function parsePortalAlert(value: unknown): PortalAlert | null {
  if (!isRecord(value)) return null;
  if (
    !isString(value.id) ||
    !isString(value.tileId) ||
    !isQuadrant(value.quadrant) ||
    !isString(value.t1Class) ||
    !isString(value.t2Class) ||
    !isString(value.hansenStatus) ||
    !isString(value.technicalNotes) ||
    !isString(value.assignedOfficer) ||
    !isString(value.dispatchNotes) ||
    !isString(value.timestamp) ||
    !isString(value.sourceLabel) ||
    !STATUS_VALUES.includes(value.status as AlertStatus) ||
    !SOURCE_VALUES.includes(value.source as AlertSource)
  ) {
    return null;
  }
  if (
    value.lat !== null &&
    value.lat !== undefined &&
    (typeof value.lat !== "number" || !Number.isFinite(value.lat))
  ) {
    return null;
  }
  if (
    value.lon !== null &&
    value.lon !== undefined &&
    (typeof value.lon !== "number" || !Number.isFinite(value.lon))
  ) {
    return null;
  }
  if (
    value.confidence !== null &&
    value.confidence !== undefined &&
    (typeof value.confidence !== "number" || !Number.isFinite(value.confidence))
  ) {
    return null;
  }
  if (
    value.ndviDelta !== null &&
    value.ndviDelta !== undefined &&
    (typeof value.ndviDelta !== "number" || !Number.isFinite(value.ndviDelta))
  ) {
    return null;
  }
  if (
    value.analystVerdict !== null &&
    value.analystVerdict !== undefined &&
    !ANALYST_VERDICT_VALUES.includes(value.analystVerdict as AnalystVerdictCode)
  ) {
    return null;
  }
  const fieldVerification = value.fieldVerification
    ? parseFieldVerdict(value.fieldVerification)
    : null;
  return {
    id: value.id,
    tileId: value.tileId,
    quadrant: value.quadrant,
    lat: typeof value.lat === "number" ? value.lat : null,
    lon: typeof value.lon === "number" ? value.lon : null,
    t1Class: value.t1Class,
    t2Class: value.t2Class,
    confidence: typeof value.confidence === "number" ? value.confidence : null,
    ndviDelta:
      typeof value.ndviDelta === "number" ? value.ndviDelta : null,
    hansenStatus: value.hansenStatus,
    analystVerdict:
      (value.analystVerdict as AnalystVerdictCode | null | undefined) ?? null,
    technicalNotes: value.technicalNotes,
    status: value.status as AlertStatus,
    assignedOfficer: value.assignedOfficer,
    dispatchNotes: value.dispatchNotes,
    timestamp: value.timestamp,
    source: value.source as AlertSource,
    sourceLabel: value.sourceLabel,
    fieldVerification,
  };
}

/**
 * Recovers safely from old or damaged browser data. Invalid records are dropped;
 * a non-object top-level payload resets the store to empty.
 */
export function parseOperationalState(value: unknown): OperationalState | null {
  if (!isRecord(value)) return null;
  if (value.version !== 1) return null;
  if (
    !Array.isArray(value.dispatchedAlerts) ||
    !Array.isArray(value.fieldVerdicts)
  ) {
    return null;
  }
  const seenAlerts = new Set<string>();
  const alerts: PortalAlert[] = [];
  for (const item of value.dispatchedAlerts) {
    const parsed = parsePortalAlert(item);
    if (parsed && !seenAlerts.has(parsed.id)) {
      seenAlerts.add(parsed.id);
      alerts.push(parsed);
    }
  }
  const seenVerdicts = new Set<string>();
  const verdicts: FieldVerdict[] = [];
  for (const item of value.fieldVerdicts) {
    const parsed = parseFieldVerdict(item);
    if (parsed && !seenVerdicts.has(parsed.alertId)) {
      seenVerdicts.add(parsed.alertId);
      verdicts.push(parsed);
    }
  }
  return { version: 1, dispatchedAlerts: alerts, fieldVerdicts: verdicts };
}

function resetCache(state: OperationalState, raw: string | null): void {
  cachedState = state;
  cachedRaw = raw;
}

function removeStoredValue(): void {
  try {
    window.localStorage.removeItem(OPERATIONAL_STORAGE_KEY);
  } catch {
    // Storage can be blocked in private browsing; memory state still works.
  }
}

export function getOperationalSnapshot(): OperationalState {
  if (typeof window === "undefined") return EMPTY_OPERATIONAL_STATE;
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(OPERATIONAL_STORAGE_KEY);
  } catch {
    return EMPTY_OPERATIONAL_STATE;
  }
  if (raw === cachedRaw) return cachedState;
  if (raw === null) {
    resetCache(EMPTY_OPERATIONAL_STATE, null);
    return cachedState;
  }
  try {
    const parsed = parseOperationalState(JSON.parse(raw));
    if (parsed === null) {
      removeStoredValue();
      resetCache(EMPTY_OPERATIONAL_STATE, null);
      return cachedState;
    }
    resetCache(parsed, raw);
    return cachedState;
  } catch {
    removeStoredValue();
    resetCache(EMPTY_OPERATIONAL_STATE, null);
    return cachedState;
  }
}

export function getOperationalServerSnapshot(): OperationalState {
  return EMPTY_OPERATIONAL_STATE;
}

function emitChange(): void {
  for (const listener of Array.from(listeners)) listener();
}

function handleStorageEvent(event: StorageEvent): void {
  if (event.key !== OPERATIONAL_STORAGE_KEY && event.key !== null) return;
  emitChange();
}

function handleLocalEvent(): void {
  emitChange();
}

function ensureWindowListeners(): void {
  if (typeof window === "undefined" || windowListenersAttached) return;
  window.addEventListener("storage", handleStorageEvent);
  window.addEventListener(OPERATIONAL_EVENT, handleLocalEvent);
  windowListenersAttached = true;
}

export function subscribeToOperationalState(listener: Listener): () => void {
  ensureWindowListeners();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function persistState(next: OperationalState): boolean {
  const raw = JSON.stringify(next);
  try {
    window.localStorage.setItem(OPERATIONAL_STORAGE_KEY, raw);
  } catch {
    return false;
  }
  resetCache(next, raw);
  emitChange();
  try {
    window.dispatchEvent(new Event(OPERATIONAL_EVENT));
  } catch {
    // Event dispatch failure does not affect the persisted state.
  }
  return true;
}

function parseCoordinate(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function parseOptionalNumber(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function dispatchAlert(input: DispatchAlertInput): DispatchResult {
  if (
    !input.id.trim() ||
    !input.tileId.trim() ||
    !isQuadrant(input.quadrant) ||
    !isString(input.t1Class) ||
    !isString(input.t2Class) ||
    !input.t1Class.trim() ||
    !input.t2Class.trim()
  ) {
    return { ok: false, reason: "invalid" };
  }
  const state = getOperationalSnapshot();
  const existing = state.dispatchedAlerts.find(
    (alert) => alert.id === input.id
  );
  if (existing) return { ok: false, reason: "duplicate", alert: existing };

  const now = new Date().toISOString();
  const alert: PortalAlert = {
    id: input.id,
    tileId: input.tileId,
    quadrant: input.quadrant,
    lat: parseCoordinate(input.lat),
    lon: parseCoordinate(input.lon),
    t1Class: input.t1Class,
    t2Class: input.t2Class,
    confidence: parseOptionalNumber(input.confidence),
    ndviDelta: parseOptionalNumber(input.ndviDelta),
    hansenStatus: input.hansenStatus || "Not available",
    analystVerdict: input.analystVerdict ?? null,
    technicalNotes: input.technicalNotes?.trim() ?? "",
    status: "DISPATCHED",
    assignedOfficer: input.assignedOfficer?.trim() || "Unassigned",
    dispatchNotes: input.dispatchNotes?.trim() ?? "",
    timestamp: now,
    source: input.source,
    sourceLabel:
      input.sourceLabel ??
      (input.source === "analyst-lab"
        ? "Analyst Lab verdict"
        : "Command escalation queue"),
    fieldVerification: null,
  };

  const next: OperationalState = {
    ...state,
    dispatchedAlerts: [alert, ...state.dispatchedAlerts],
  };
  if (!persistState(next)) return { ok: false, reason: "storage" };
  return { ok: true, alert };
}

export function submitFieldVerdict(input: FieldVerdictInput): VerdictResult {
  if (
    !input.alertId.trim() ||
    !FIELD_VERDICT_VALUES.includes(input.verdict) ||
    !input.officer.trim()
  ) {
    return { ok: false, reason: "invalid" };
  }
  const state = getOperationalSnapshot();
  const alertIndex = state.dispatchedAlerts.findIndex(
    (alert) => alert.id === input.alertId
  );
  if (alertIndex < 0) return { ok: false, reason: "not_found" };
  const targetAlert = state.dispatchedAlerts[alertIndex];
  if (!canTransitionAlertStatus(targetAlert.status, "VERIFIED")) {
    return { ok: false, reason: "duplicate" };
  }
  if (
    state.fieldVerdicts.some((verdict) => verdict.alertId === input.alertId)
  ) {
    return { ok: false, reason: "duplicate" };
  }
  const verifiedAt = new Date().toISOString();
  const verdict: FieldVerdict = {
    alertId: input.alertId,
    verdict: input.verdict,
    notes: input.notes.trim(),
    officer: input.officer.trim(),
    verifiedAt,
  };
  const alerts = [...state.dispatchedAlerts];
  alerts[alertIndex] = {
    ...alerts[alertIndex],
    status: "VERIFIED",
    fieldVerification: verdict,
  };
  const next: OperationalState = {
    version: 1,
    dispatchedAlerts: alerts,
    fieldVerdicts: [verdict, ...state.fieldVerdicts],
  };
  if (!persistState(next)) return { ok: false, reason: "storage" };
  return { ok: true, verdict };
}

export function resetOperationalStateForTests(): void {
  cachedRaw = null;
  cachedState = EMPTY_OPERATIONAL_STATE;
  listeners.clear();
}
