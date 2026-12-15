import type { QuadrantId } from "@/types/gapAnalysis";

export type AlertStatus = "DETECTED" | "DISPATCHED" | "VERIFIED";

export type AnalystVerdictCode = "Q1" | "Q2" | "Q3";

export type FieldVerdictCode =
  | "illegal_logging"
  | "agricultural_encroachment"
  | "natural_disturbance"
  | "false_alarm";

export type AlertSource = "analyst-lab" | "command-queue";

export interface FieldVerdict {
  alertId: string;
  verdict: FieldVerdictCode;
  notes: string;
  officer: string;
  verifiedAt: string;
}

export interface PortalAlert {
  id: string;
  tileId: string;
  quadrant: QuadrantId;
  lat: number | null;
  lon: number | null;
  t1Class: string;
  t2Class: string;
  confidence: number | null;
  ndviDelta: number | null;
  hansenStatus: string;
  analystVerdict: AnalystVerdictCode | null;
  technicalNotes: string;
  status: AlertStatus;
  assignedOfficer: string;
  dispatchNotes: string;
  timestamp: string;
  source: AlertSource;
  sourceLabel: string;
  fieldVerification: FieldVerdict | null;
}

export interface OperationalState {
  version: 1;
  dispatchedAlerts: PortalAlert[];
  fieldVerdicts: FieldVerdict[];
}

export interface DispatchAlertInput {
  id: string;
  tileId: string;
  quadrant: QuadrantId;
  lat?: number | null;
  lon?: number | null;
  t1Class: string;
  t2Class: string;
  confidence?: number | null;
  ndviDelta?: number | null;
  hansenStatus: string;
  analystVerdict?: AnalystVerdictCode | null;
  technicalNotes?: string;
  assignedOfficer?: string;
  dispatchNotes?: string;
  source: AlertSource;
  sourceLabel?: string;
}

export interface FieldVerdictInput {
  alertId: string;
  verdict: FieldVerdictCode;
  notes: string;
  officer: string;
}

export interface DispatchResult {
  ok: boolean;
  reason?: "invalid" | "duplicate" | "storage";
  alert?: PortalAlert;
}

export interface VerdictResult {
  ok: boolean;
  reason?: "invalid" | "not_found" | "duplicate" | "storage";
  verdict?: FieldVerdict;
}
