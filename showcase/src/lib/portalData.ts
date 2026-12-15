import type { QuadrantId } from "@/types/gapAnalysis";
import type {
  AlertStatus,
  AnalystVerdictCode,
  FieldVerdictCode,
} from "@/types/alerts";
import type {
  RoleId,
  RoleProfile,
  WorkspaceDefinition,
} from "@/types/portal";

export const DEMO_PASSKEY = "canopy-gfw-demo";
export const SESSION_STORAGE_KEY = "canopy_portal_session";
export const OPERATIONAL_STORAGE_KEY = "canopy_portal_operational_v1";

export const REPOSITORY_URL = "https://github.com/barnorris05-bond/deforestation";
export const DOCUMENTATION_URL = `${REPOSITORY_URL}#readme`;

export const ROLE_IDS: readonly RoleId[] = [
  "command",
  "analyst",
  "ranger",
  "auditor",
];

export const ROLES: Record<RoleId, RoleProfile> = {
  command: {
    id: "command",
    displayName: "Forest Command",
    shortName: "Command",
    user: "Dr. A. Sharma",
    email: "command@canopy-gfw.org",
    description: "National & Regional GFW Gap Intelligence.",
    workspaceHref: "/portal/command",
    roleTag: "Admin / Policy View",
    loginCardTitle: "Forest Command",
    loginCardSubtitle: "Admin / Policy View",
    loginCardSummary:
      "Review calibrated risk, regional loss intensity, gap taxonomy and escalations.",
    ctaLabel: "Enter Forest Command portal →",
    accent: "#00FF88",
  },
  analyst: {
    id: "analyst",
    displayName: "Remote Sensing Analyst",
    shortName: "Analyst",
    user: "M. Patel",
    email: "analyst@canopy-gfw.org",
    description: "Bi-Temporal Patch Inference & Grad-CAM Lab.",
    workspaceHref: "/portal/analyst",
    roleTag: "Scrutiny / ML Lab",
    loginCardTitle: "Remote Sensing Analyst",
    loginCardSubtitle: "Scrutiny / ML Lab",
    loginCardSummary:
      "Inspect satellite patches, Grad-CAM evidence, temperature scaling and verdicts.",
    ctaLabel: "Enter Analyst Lab portal →",
    accent: "#38BDF8",
  },
  ranger: {
    id: "ranger",
    displayName: "Field Conservation Officer",
    shortName: "Field Ranger",
    user: "R. Nair",
    email: "ranger@canopy-gfw.org",
    description: "Ground-Truth Alert Verification & Dispatch.",
    workspaceHref: "/portal/ranger",
    roleTag: "Regional Ground Desk",
    loginCardTitle: "Field Ranger",
    loginCardSubtitle: "Regional Ground Desk",
    loginCardSummary:
      "Locate dispatched alerts, inspect evidence and record ground-truth field verdicts.",
    ctaLabel: "Enter Field Ranger portal →",
    accent: "#FFB020",
  },
  auditor: {
    id: "auditor",
    displayName: "ML & Calibration Auditor",
    shortName: "Auditor",
    user: "S. Verma",
    email: "auditor@canopy-gfw.org",
    description: "EuroSAT Benchmark, Temperature Scaling & ONNX Audit.",
    workspaceHref: "/portal/auditor",
    roleTag: "Benchmark & QA",
    loginCardTitle: "Calibration Auditor",
    loginCardSubtitle: "Benchmark & QA",
    loginCardSummary:
      "Audit the confusion matrix, calibration evidence, class metrics and reproducibility ledger.",
    ctaLabel: "Enter Calibration Audit portal →",
    accent: "#FF2A3C",
  },
};

export const ROLE_PREVIEW_ORDER: readonly RoleId[] = [
  "command",
  "analyst",
  "ranger",
  "auditor",
];

export const WORKSPACES: readonly WorkspaceDefinition[] = [
  {
    id: "command",
    href: "/portal/command",
    tabLabel: "Command Center",
    title: "Forest Command Center",
    description: "Executive and regional gap intelligence.",
  },
  {
    id: "analyst",
    href: "/portal/analyst",
    tabLabel: "Patch & Grad-CAM Lab",
    title: "Remote Sensing Analyst Lab",
    description: "Satellite patch inference and Grad-CAM evidence.",
  },
  {
    id: "ranger",
    href: "/portal/ranger",
    tabLabel: "Field Verification",
    title: "Field Verification Desk",
    description: "Ground-truth alert verification and dispatch.",
  },
  {
    id: "auditor",
    href: "/portal/auditor",
    tabLabel: "Calibration & Audit",
    title: "Calibration & Audit Workspace",
    description: "Model performance, calibration and reproducibility.",
  },
];

export const DEFAULT_ROLE: RoleId = "command";

export function isRoleId(value: unknown): value is RoleId {
  return (
    typeof value === "string" &&
    (ROLE_IDS as readonly string[]).includes(value)
  );
}

export function normalizeRoleId(value: unknown): RoleId {
  return isRoleId(value) ? value : DEFAULT_ROLE;
}

export function getWorkspace(id: RoleId): WorkspaceDefinition {
  const found = WORKSPACES.find((item) => item.id === id);
  return found ?? WORKSPACES[0];
}

export interface QuadrantMeta {
  id: QuadrantId;
  shortLabel: string;
  label: string;
  description: string;
  color: string;
  darkText: string;
}

export const QUADRANT_META: Record<QuadrantId, QuadrantMeta> = {
  Q1: {
    id: "Q1",
    shortLabel: "Confirmed Loss",
    label: "Confirmed Loss Agreement",
    description:
      "Model and GFW both flag conversion. Driver attribution adds value.",
    color: "#FF2A3C",
    darkText: "#1A0306",
  },
  Q2: {
    id: "Q2",
    shortLabel: "Omission Gap",
    label: "Model Omission Gap (GFW-Only)",
    description:
      "GFW flags loss the model misses. Sub-patch clearing or under-canopy change.",
    color: "#FFB020",
    darkText: "#1A1102",
  },
  Q3: {
    id: "Q3",
    shortLabel: "Early Commission",
    label: "DL Early-Detection Commission Gap",
    description:
      "Model flags loss GFW misses. Small-scale change or early structural damage.",
    color: "#FF1E56",
    darkText: "#F5F5F7",
  },
  Q4: {
    id: "Q4",
    shortLabel: "Intact Canopy",
    label: "Intact Canopy / Non-Forest",
    description: "Neither source flags loss in this tile.",
    color: "#00FF88",
    darkText: "#02140B",
  },
};

export const QUADRANT_ORDER: readonly QuadrantId[] = ["Q1", "Q2", "Q3", "Q4"];

export const STATUS_META: Record<
  AlertStatus,
  { label: string; color: string }
> = {
  DETECTED: { label: "DETECTED", color: "#38BDF8" },
  DISPATCHED: { label: "DISPATCHED", color: "#FFB020" },
  VERIFIED: { label: "VERIFIED", color: "#00FF88" },
};

export const ANALYST_VERDICTS: ReadonlyArray<{
  code: AnalystVerdictCode;
  title: string;
  description: string;
  color: string;
}> = [
  {
    code: "Q1",
    title: "Confirm Q1 — Confirmed Loss Agreement",
    description:
      "Model transition and GFW lossyear both flag this tile as loss.",
    color: "#FF2A3C",
  },
  {
    code: "Q2",
    title: "Flag Q2 — GFW-Only Omission Gap",
    description:
      "GFW flags loss that the model did not detect at tile scale.",
    color: "#FFB020",
  },
  {
    code: "Q3",
    title: "Flag Q3 — DL Early-Detection Commission Gap",
    description:
      "Model flags a change that GFW did not flag for this period.",
    color: "#FF1E56",
  },
];

export const FIELD_VERDICT_OPTIONS: ReadonlyArray<{
  code: FieldVerdictCode;
  label: string;
  description: string;
}> = [
  {
    code: "illegal_logging",
    label: "Verified Illegal Logging",
    description: "Ground observation confirms unauthorized timber removal.",
  },
  {
    code: "agricultural_encroachment",
    label: "Agricultural Encroachment",
    description: "Ground observation confirms clearing for crops or pasture.",
  },
  {
    code: "natural_disturbance",
    label: "Natural Canopy Disturbance",
    description: "Ground observation points to fire, wind or another natural cause.",
  },
  {
    code: "false_alarm",
    label: "Intact Forest — False Alarm",
    description: "Ground observation finds canopy intact at the reported location.",
  },
];

export const FIELD_VERDICT_LABELS: Record<FieldVerdictCode, string> = {
  illegal_logging: "Verified Illegal Logging",
  agricultural_encroachment: "Agricultural Encroachment",
  natural_disturbance: "Natural Canopy Disturbance",
  false_alarm: "Intact Forest — False Alarm",
};

export const OFFICER_OPTIONS: readonly string[] = [
  "R. Nair",
  "L. Costa",
  "A. Ferreira",
  "Unassigned",
];

export function formatUtcDateTime(iso: string | null | undefined): string {
  if (!iso) return "Not available";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Not available";
  return `${date.toISOString().replace("T", " ").slice(0, 16)} UTC`;
}

export function formatShortTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toISOString().slice(11, 16);
}

export function formatPercent(
  value: number | null | undefined,
  digits = 2
): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  return `${(value * 100).toFixed(digits)}%`;
}

export function formatNumber(
  value: number | null | undefined,
  digits = 0
): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  return value.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}
