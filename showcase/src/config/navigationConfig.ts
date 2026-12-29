import {
  Activity, BarChart3, BellRing, Bot, Clapperboard, Clock, CreditCard, Database,
  FileDown, FileJson, Filter, FolderKanban, Gauge, GitCompare, Images,
  LayoutDashboard, Library, ListOrdered, Network, Plug, ScanLine, ScrollText,
  Settings, ShieldCheck, SlidersHorizontal, SquareKanban, Terminal, Zap,
  type LucideIcon,
} from "lucide-react";
import { can, type Permission, type Role } from "./rbac";

export type TabId = "overview" | "projects" | "agents" | "signals" | "media" | "settings";
export type BadgeKey = "openAlerts" | "activeRuns" | "tier1Signals";

export interface SubtabConfig {
  id: string;
  label: string;
  icon: LucideIcon;
  permission: Permission;
  description: string;
  emptyTitle: string;
  badge?: BadgeKey;
}

export interface TabConfig {
  id: TabId;
  label: string;
  icon: LucideIcon;
  chord: string;
  badge?: BadgeKey;
  subtabs: readonly [SubtabConfig, ...SubtabConfig[]];
}

export const NAVIGATION: readonly TabConfig[] = [
  {
    id: "overview", label: "Overview", icon: LayoutDashboard, chord: "o", badge: "openAlerts",
    subtabs: [
      { id: "telemetry", label: "Executive Telemetry", icon: Gauge, permission: "app:read", description: "Success rate, active runs, signals and spend.", emptyTitle: "No telemetry yet" },
      { id: "activity", label: "Live Activity", icon: Activity, permission: "app:read", description: "Streaming workspace events.", emptyTitle: "No activity in this window" },
      { id: "alerts", label: "KPI & SLA Alerts", icon: BellRing, permission: "app:read", description: "Threshold breaches and SLA countdowns.", emptyTitle: "All SLAs are inside target", badge: "openAlerts" },
      { id: "launch", label: "Quick Launch", icon: Zap, permission: "run:execute", description: "Pinned actions with cost estimates.", emptyTitle: "No pinned actions" },
    ],
  },
  {
    id: "projects", label: "Projects", icon: FolderKanban, chord: "p",
    subtabs: [
      { id: "grid", label: "Active Projects", icon: SquareKanban, permission: "app:read", description: "Grid and Kanban of projects.", emptyTitle: "No projects yet" },
      { id: "stack", label: "Repo Stack Mapper", icon: Network, permission: "app:read", description: "Map the 100-repo catalog to a project.", emptyTitle: "No repositories mapped" },
      { id: "engine", label: "Visual Engine", icon: SlidersHorizontal, permission: "project:write", description: "Configure Mode 1–7 engines.", emptyTitle: "Select a project to configure" },
      { id: "blueprints", label: "Blueprint Versions", icon: FileDown, permission: "app:read", description: "Version, diff and export blueprints.", emptyTitle: "No versions saved" },
    ],
  },
  {
    id: "agents", label: "Agents", icon: Bot, chord: "a", badge: "activeRuns",
    subtabs: [
      { id: "catalog", label: "Skill Catalog", icon: Library, permission: "app:read", description: "All 32 SKILL.md modules.", emptyTitle: "No skill matches" },
      { id: "runs", label: "Run Queue", icon: ListOrdered, permission: "app:read", description: "Queued and finished runs with logs.", emptyTitle: "No runs queued", badge: "activeRuns" },
      { id: "waterfall", label: "Cost Waterfall", icon: Filter, permission: "app:read", description: "Cost gates and verification results.", emptyTitle: "No enrichment has run" },
      { id: "config", label: "Config Editor", icon: FileJson, permission: "config:write", description: "Edit pipeline-plays.config.json.", emptyTitle: "No config found" },
    ],
  },
  {
    id: "signals", label: "Signals", icon: Database, chord: "s", badge: "tier1Signals",
    subtabs: [
      { id: "timeline", label: "Signal Timeline", icon: Clock, permission: "app:read", description: "Tiered multi-signal timeline.", emptyTitle: "No signals in range", badge: "tier1Signals" },
      { id: "diff", label: "Snapshot Diff", icon: GitCompare, permission: "app:read", description: "Today minus yesterday.", emptyTitle: "Two snapshots are required" },
      { id: "charts", label: "Charts & Funnels", icon: BarChart3, permission: "app:read", description: "Funnels and trends.", emptyTitle: "Not enough data to chart" },
      { id: "export", label: "Export Workbench", icon: FileDown, permission: "data:export", description: "CSV, Parquet and DuckDB exports.", emptyTitle: "No exports yet" },
    ],
  },
  {
    id: "media", label: "Media", icon: Clapperboard, chord: "m",
    subtabs: [
      { id: "library", label: "Asset Library", icon: Images, permission: "app:read", description: "Assets and posters.", emptyTitle: "No assets uploaded" },
      { id: "scrub", label: "Scrub Inspector", icon: ScanLine, permission: "app:read", description: "Frames, keyframes and seams.", emptyTitle: "Select a video or sequence" },
      { id: "ffmpeg", label: "FFmpeg Generator", icon: Terminal, permission: "asset:write", description: "GOP-8 and GOP-4 commands.", emptyTitle: "Choose a preset" },
      { id: "budget", label: "Perf Budget", icon: Gauge, permission: "app:read", description: "Bundle and media budgets.", emptyTitle: "No CI report received" },
    ],
  },
  {
    id: "settings", label: "Settings", icon: Settings, chord: "t",
    subtabs: [
      { id: "access", label: "Access Control", icon: ShieldCheck, permission: "member:manage", description: "Members, invites and roles.", emptyTitle: "Only you are here" },
      { id: "integrations", label: "Keys & MCP", icon: Plug, permission: "integration:manage", description: "API keys and tool connections.", emptyTitle: "No keys or connections" },
      { id: "billing", label: "Billing & Breakers", icon: CreditCard, permission: "billing:manage", description: "Usage limits and circuit breakers.", emptyTitle: "No usage this period" },
      { id: "audit", label: "Audit & Security", icon: ScrollText, permission: "audit:read", description: "Append-only audit log and policies.", emptyTitle: "No events match" },
    ],
  },
];

export const hrefFor = (tab: TabId, sub: string): string => `/app/${tab}/${sub}`;

export const findTab = (tabId: string): TabConfig | undefined => NAVIGATION.find((t) => t.id === tabId);

export function findView(tabId: string, subId: string) {
  const tab = findTab(tabId);
  const sub = tab?.subtabs.find((s) => s.id === subId);
  return tab && sub ? { tab, sub } : undefined;
}

export const allowedSubtabs = (tab: TabConfig, role: Role): SubtabConfig[] =>
  tab.subtabs.filter((s) => can(role, s.permission));

export const allowedTabs = (role: Role): TabConfig[] =>
  NAVIGATION.filter((t) => allowedSubtabs(t, role).length > 0);

export function defaultHref(tab: TabConfig, role: Role): string {
  const first = allowedSubtabs(tab, role)[0] ?? tab.subtabs[0];
  return hrefFor(tab.id, first.id);
}
