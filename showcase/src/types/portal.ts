export type RoleId = "command" | "analyst" | "ranger" | "auditor";

export interface RoleProfile {
  id: RoleId;
  displayName: string;
  shortName: string;
  user: string;
  email: string;
  description: string;
  workspaceHref: string;
  roleTag: string;
  loginCardTitle: string;
  loginCardSubtitle: string;
  loginCardSummary: string;
  ctaLabel: string;
  accent: string;
}

export interface WorkspaceDefinition {
  id: RoleId;
  href: string;
  tabLabel: string;
  title: string;
  description: string;
}

export interface PortalSession {
  version: 1;
  roleId: RoleId;
  user: string;
  email: string;
  signedInAt: string;
}

export interface AuthResult {
  ok: boolean;
  session?: PortalSession;
  error?: string;
}

export interface WorkspaceAuditSummary {
  checks_passed: number;
  checks_total: number;
  status: "PASS" | "FAIL";
  command: string;
}

export interface PytestSummary {
  passed: number;
  failed: number;
  command: string;
}

export interface SplitIntegritySummary {
  train: number;
  val: number;
  test: number;
  path_overlaps: number;
  md5_overlaps: number;
  stratification_identical: boolean;
}

export interface OnnxParitySummary {
  n_parity_samples: number;
  top1_agreement: number;
  max_abs_diff: number;
  mean_abs_diff: number;
  tolerance: number;
  model_path: string;
  image_size: number;
}

export interface IntegritySummary {
  generated_at: string;
  verification_scope: string;
  workspace_audit: WorkspaceAuditSummary;
  pytest: PytestSummary;
  splits: SplitIntegritySummary;
  onnx_parity: OnnxParitySummary;
  checkpoint: {
    filename: string;
    size_bytes: number;
    status: "verified";
  };
  notes: string[];
}
