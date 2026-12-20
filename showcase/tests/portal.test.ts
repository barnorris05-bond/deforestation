import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import {
  canAccessWorkspace,
  getRoleNavigation,
  hasPermission,
} from "@/lib/permissions";
import { isRoleId, normalizeRoleId, ROLES } from "@/lib/portalData";
import {
  ALLOWED_STATUS_TRANSITIONS,
  canTransitionAlertStatus,
  dispatchAlert,
  getOperationalSnapshot,
  parseOperationalState,
  resetOperationalStateForTests,
  submitFieldVerdict,
} from "@/lib/portalStorage";
import {
  buildAuditReport,
  buildPerClassMetricsCsv,
} from "@/lib/exportAudit";
import {
  validateFeatureCollection,
  validateGapSummary,
  validateMetrics,
} from "@/lib/validation";

function installMockWindow() {
  const store = new Map<string, string>();
  const listeners = new Map<string, Set<() => void>>();
  (globalThis as Record<string, unknown>).window = {
    localStorage: {
      getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
      setItem: (key: string, value: string) => {
        store.set(key, String(value));
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
    },
    addEventListener: (event: string, fn: () => void) => {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event)!.add(fn);
    },
    removeEventListener: (event: string, fn: () => void) => {
      listeners.get(event)?.delete(fn);
    },
    dispatchEvent: () => true,
  };
  return store;
}

test("role permissions enforce strict workspace access and role-appropriate actions", () => {
  assert.equal(isRoleId("command"), true);
  assert.equal(isRoleId("unknown-role"), false);
  assert.equal(normalizeRoleId("bogus"), "command");

  assert.equal(canAccessWorkspace("command", "command"), true);
  assert.equal(canAccessWorkspace("command", "auditor"), false);
  assert.equal(canAccessWorkspace("ranger", "analyst"), false);
  assert.equal(canAccessWorkspace(null, "command"), false);

  assert.equal(hasPermission("command", "update_alert_status"), true);
  assert.equal(hasPermission("command", "run_predictions"), false);
  assert.equal(hasPermission("analyst", "run_predictions"), true);
  assert.equal(hasPermission("analyst", "export_reports"), false);
  assert.equal(hasPermission("ranger", "verify_alerts"), true);
  assert.equal(hasPermission("ranger", "access_admin_controls"), false);
  assert.equal(hasPermission("auditor", "export_reports"), true);
  assert.equal(hasPermission("auditor", "verify_alerts"), false);

  for (const roleId of Object.keys(ROLES) as Array<keyof typeof ROLES>) {
    const nav = getRoleNavigation(roleId);
    assert.ok(nav.length >= 2);
    assert.ok(nav[0].id.startsWith(ROLES[roleId].workspaceHref));
  }
});

test("shared alert lifecycle enforces valid transitions and blocks duplicates", () => {
  installMockWindow();
  resetOperationalStateForTests();

  assert.deepEqual(ALLOWED_STATUS_TRANSITIONS.DETECTED, ["DISPATCHED"]);
  assert.deepEqual(ALLOWED_STATUS_TRANSITIONS.DISPATCHED, ["VERIFIED"]);
  assert.deepEqual(ALLOWED_STATUS_TRANSITIONS.VERIFIED, []);
  assert.equal(canTransitionAlertStatus("DISPATCHED", "VERIFIED"), true);
  assert.equal(canTransitionAlertStatus("VERIFIED", "DISPATCHED"), false);

  const dispatched = dispatchAlert({
    id: "ALT-TEST-1",
    tileId: "tile-0-0",
    quadrant: "Q2",
    lat: -10.5,
    lon: -62.5,
    t1Class: "Forest",
    t2Class: "HerbaceousVegetation",
    confidence: 0.91,
    hansenStatus: "GFW loss flag",
    assignedOfficer: "R. Nair",
    dispatchNotes: "Inspect canopy edge",
    source: "command-queue",
  });
  assert.equal(dispatched.ok, true);
  assert.equal(dispatched.alert?.status, "DISPATCHED");

  const dupDispatch = dispatchAlert({
    id: "ALT-TEST-1",
    tileId: "tile-0-0",
    quadrant: "Q2",
    t1Class: "Forest",
    t2Class: "HerbaceousVegetation",
    hansenStatus: "GFW loss flag",
    source: "command-queue",
  });
  assert.equal(dupDispatch.ok, false);
  assert.equal(dupDispatch.reason, "duplicate");

  const verified = submitFieldVerdict({
    alertId: "ALT-TEST-1",
    verdict: "illegal_logging",
    notes: "Confirmed selective clearing",
    officer: "R. Nair",
  });
  assert.equal(verified.ok, true);

  const snapshot = getOperationalSnapshot();
  assert.equal(snapshot.dispatchedAlerts[0].status, "VERIFIED");

  const dupVerdict = submitFieldVerdict({
    alertId: "ALT-TEST-1",
    verdict: "false_alarm",
    notes: "Attempted overwrite",
    officer: "R. Nair",
  });
  assert.equal(dupVerdict.ok, false);
  assert.equal(dupVerdict.reason, "duplicate");

  assert.equal(parseOperationalState({ version: 99 }), null);
});

test("research artifacts validate cleanly and export real JSON and CSV outputs", () => {
  const apiDir = path.resolve(process.cwd(), "public/data/api");
  const metricsRaw = JSON.parse(
    fs.readFileSync(path.join(apiDir, "metrics_summary.json"), "utf-8")
  );
  const gapRaw = JSON.parse(
    fs.readFileSync(path.join(apiDir, "gap_analysis_summary.json"), "utf-8")
  );
  const geoRaw = JSON.parse(
    fs.readFileSync(path.join(apiDir, "quadrants_sample.geojson"), "utf-8")
  );

  const metrics = validateMetrics(metricsRaw);
  const gap = validateGapSummary(gapRaw);
  const collection = validateFeatureCollection(geoRaw);

  assert.ok(metrics !== null);
  assert.ok(gap !== null);
  assert.ok(collection !== null);
  assert.equal(metrics.n_samples, 2700);
  assert.ok(Math.abs(metrics.accuracy - 0.975185) < 1e-6);
  assert.ok(Math.abs(metrics.ece_before - 0.096072) < 1e-6);
  assert.ok(Math.abs(metrics.ece_after - 0.005525) < 1e-6);
  assert.ok(Math.abs(metrics.temperature - 0.579399) < 1e-6);
  assert.equal(gap.n_tiles, 225);
  assert.equal(collection.features.length, 225);

  const report = buildAuditReport({ metrics, gap, integrity: null });
  assert.equal(report.evaluation_metrics.n_samples, 2700);
  assert.equal(report.gap_analysis.available, true);
  assert.equal(report.integrity_checks.available, false);

  const csv = buildPerClassMetricsCsv(metrics);
  const lines = csv.trim().split("\n");
  assert.equal(lines.length, 11);
  assert.ok(lines[0].startsWith("label,class_name,precision,recall,f1,iou,support"));
});
