"use client";
import React, { type ComponentType } from "react";
import { Lock } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { findView, type TabId } from "@/config/navigationConfig";
import { AccessView } from "./AccessView";
import { AlertsView } from "./AlertsView";
import { ActivityView } from "./ActivityView";
import { AuditView } from "./AuditView";
import { BillingView } from "./BillingView";
import { BlueprintsView } from "./BlueprintsView";
import { BudgetView } from "./BudgetView";
import { ChartsView } from "./ChartsView";
import { ConfigEditorView } from "./ConfigEditorView";
import { DiffView } from "./DiffView";
import { EngineConfiguratorView } from "./EngineConfiguratorView";
import { ExportView } from "./ExportView";
import { FfmpegView } from "./FfmpegView";
import { IntegrationsView } from "./IntegrationsView";
import { LaunchView } from "./LaunchView";
import { LibraryView } from "./LibraryView";
import { ProjectsView } from "./ProjectsView";
import { RunsView } from "./RunsView";
import { ScrubInspectorView } from "./ScrubInspectorView";
import { SkillCatalogView } from "./SkillCatalogView";
import { StackMapperView } from "./StackMapperView";
import { TelemetryView } from "./TelemetryView";
import { TimelineView } from "./TimelineView";
import { WaterfallView } from "./WaterfallView";

const VIEWS: Record<`${TabId}/${string}`, ComponentType> = {
  "overview/telemetry": TelemetryView,
  "overview/activity": ActivityView,
  "overview/alerts": AlertsView,
  "overview/launch": LaunchView,
  "projects/grid": ProjectsView,
  "projects/stack": StackMapperView,
  "projects/engine": EngineConfiguratorView,
  "projects/blueprints": BlueprintsView,
  "agents/catalog": SkillCatalogView,
  "agents/runs": RunsView,
  "agents/waterfall": WaterfallView,
  "agents/config": ConfigEditorView,
  "signals/timeline": TimelineView,
  "signals/diff": DiffView,
  "signals/charts": ChartsView,
  "signals/export": ExportView,
  "media/library": LibraryView,
  "media/scrub": ScrubInspectorView,
  "media/ffmpeg": FfmpegView,
  "media/budget": BudgetView,
  "settings/access": AccessView,
  "settings/integrations": IntegrationsView,
  "settings/billing": BillingView,
  "settings/audit": AuditView,
};

export function SubtabView({ tabId, subId, forbidden }: { tabId: TabId; subId: string; forbidden: boolean }) {
  const view = findView(tabId, subId);
  if (!view) return null;
  const View = VIEWS[`${tabId}/${subId}`];
  return (
    <section aria-labelledby="view-title" className="space-y-4">
      <header>
        <h1 id="view-title" className="text-xl font-semibold">{view.sub.label}</h1>
        <p className="text-sm text-sw-fg2">{view.sub.description}</p>
      </header>
      {forbidden ? (
        <EmptyState icon={Lock} title="Access restricted" description={`Requires the ${view.sub.permission} permission.`} />
      ) : (
        <ErrorBoundary resetKey={`${tabId}/${subId}`}>
          {View ? <View /> : <EmptyState title={view.sub.emptyTitle} description={view.sub.description} />}
        </ErrorBoundary>
      )}
    </section>
  );
}
