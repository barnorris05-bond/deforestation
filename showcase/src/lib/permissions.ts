import type { RoleId } from "@/types/portal";

/**
 * Central role-permission configuration for the CANOPY // GFW demonstration portal.
 *
 * IMPORTANT: Because the FastAPI backend does not implement server-side authentication
 * or RBAC, these checks govern frontend demonstration navigation and UI controls only.
 * They are not a production security boundary.
 */
export type PortalPermission =
  | "view_dashboards"
  | "view_research_metrics"
  | "run_predictions"
  | "create_observations"
  | "verify_alerts"
  | "update_alert_status"
  | "view_audit_data"
  | "export_reports"
  | "access_admin_controls";

export interface RolePermissionSpec {
  roleId: RoleId;
  allowedWorkspaces: readonly RoleId[];
  permissions: readonly PortalPermission[];
  navSections: ReadonlyArray<{ id: string; label: string }>;
}

export const ROLE_PERMISSION_CONFIG: Record<RoleId, RolePermissionSpec> = {
  command: {
    roleId: "command",
    allowedWorkspaces: ["command"],
    permissions: [
      "view_dashboards",
      "view_research_metrics",
      "update_alert_status",
      "access_admin_controls",
    ],
    navSections: [
      { id: "/portal/command", label: "Command Center" },
      { id: "/portal/command#sector-matrix-heading", label: "Regional Sectors" },
      { id: "/portal/command#queue-heading", label: "Alert Queue" },
      { id: "/portal/command#audit-log-heading", label: "Operational Activity" },
    ],
  },
  analyst: {
    roleId: "analyst",
    allowedWorkspaces: ["analyst"],
    permissions: [
      "view_dashboards",
      "view_research_metrics",
      "run_predictions",
      "update_alert_status",
    ],
    navSections: [
      { id: "/portal/analyst", label: "Patch & Grad-CAM Lab" },
      { id: "/portal/analyst#patch-selection-heading", label: "Dataset & Samples" },
      { id: "/portal/analyst#inference-heading", label: "Inference" },
    ],
  },
  ranger: {
    roleId: "ranger",
    allowedWorkspaces: ["ranger"],
    permissions: [
      "view_dashboards",
      "create_observations",
      "verify_alerts",
      "update_alert_status",
    ],
    navSections: [
      { id: "/portal/ranger", label: "Field Verification" },
      { id: "/portal/ranger#spatial-viewport-heading", label: "Spatial Map" },
      { id: "/portal/ranger#verification-record-heading", label: "Observations & Verdicts" },
    ],
  },
  auditor: {
    roleId: "auditor",
    allowedWorkspaces: ["auditor"],
    permissions: [
      "view_dashboards",
      "view_research_metrics",
      "view_audit_data",
      "export_reports",
    ],
    navSections: [
      { id: "/portal/auditor", label: "Calibration & Audit" },
      { id: "/portal/auditor#confusion-heading", label: "Confusion Matrix" },
      { id: "/portal/auditor#calibration-heading", label: "Calibration" },
      { id: "/portal/auditor#export-heading", label: "Export" },
    ],
  },
};

export function getRolePermissions(roleId: RoleId): readonly PortalPermission[] {
  return ROLE_PERMISSION_CONFIG[roleId].permissions;
}

export function hasPermission(
  roleId: RoleId | null | undefined,
  permission: PortalPermission
): boolean {
  if (!roleId || !(roleId in ROLE_PERMISSION_CONFIG)) return false;
  return ROLE_PERMISSION_CONFIG[roleId].permissions.includes(permission);
}

export function canAccessWorkspace(
  roleId: RoleId | null | undefined,
  targetWorkspace: RoleId
): boolean {
  if (!roleId || !(roleId in ROLE_PERMISSION_CONFIG)) return false;
  return ROLE_PERMISSION_CONFIG[roleId].allowedWorkspaces.includes(targetWorkspace);
}

export function getRoleNavigation(
  roleId: RoleId
): ReadonlyArray<{ id: string; label: string }> {
  return ROLE_PERMISSION_CONFIG[roleId].navSections;
}
