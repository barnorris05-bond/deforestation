"use client";
import React, { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Menu, Moon, PanelLeft, Search, Sun, X } from "lucide-react";
import { allowedSubtabs, allowedTabs, defaultHref, findView, hrefFor } from "@/config/navigationConfig";
import { RoleProvider } from "@/hooks/useRoleGate";
import { useAppStore } from "@/state/appStore";
import type { Role } from "@/config/rbac";
import { CommandPalette } from "./CommandPalette";
import { TabSubtabNav } from "./TabSubtabNav";

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

function useShellShortcuts(role: Role) {
  const router = useRouter();
  const pathname = usePathname();
  const chordAt = useRef(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const store = useAppStore.getState();
      const key = e.key.toLowerCase();
      if ((e.metaKey || e.ctrlKey) && key === "k") {
        e.preventDefault();
        store.setPalette(!store.paletteOpen);
        return;
      }
      if (store.paletteOpen || isTypingTarget(e.target)) return;
      if ((e.metaKey || e.ctrlKey) && key === "b") {
        e.preventDefault();
        store.toggleSidebar();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector("[aria-modal='true']")) return;

      if (Date.now() - chordAt.current < 1000) {
        chordAt.current = 0;
        const tab = allowedTabs(role).find((t) => t.chord === key);
        if (tab) {
          e.preventDefault();
          router.push(defaultHref(tab, role));
          return;
        }
      }
      if (key === "g") {
        chordAt.current = Date.now();
        return;
      }
      if (key === "[" || key === "]") {
        const [, , tabId = "", subId = ""] = pathname.split("/");
        const view = findView(tabId, subId);
        if (!view) return;
        const subs = allowedSubtabs(view.tab, role);
        const index = subs.findIndex((s) => s.id === subId);
        const next = subs[(index + (key === "]" ? 1 : -1) + subs.length) % subs.length];
        if (next) router.push(hrefFor(view.tab.id, next.id));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pathname, role, router]);
}

function SidebarLinks({ role, collapsed }: { role: Role; collapsed: boolean }) {
  const pathname = usePathname();
  const badges = useAppStore((s) => s.badges);
  const setMobileNav = useAppStore((s) => s.setMobileNav);
  return (
    <nav aria-label="Workspace" className="space-y-1 p-2">
      {allowedTabs(role).map((tab) => {
        const active = pathname.startsWith(`/app/${tab.id}/`);
        const Icon = tab.icon;
        const count = tab.badge ? badges[tab.badge] : 0;
        return (
          <Link
            key={tab.id}
            href={defaultHref(tab, role)}
            onClick={() => setMobileNav(false)}
            aria-current={active ? "page" : undefined}
            title={collapsed ? tab.label : undefined}
            className={`flex h-10 items-center gap-3 rounded-md border px-3 text-sm transition-colors ${
              active ? "border-sw-active bg-sw-surface text-sw-fg" : "border-transparent text-sw-fg2 hover:bg-sw-surface"
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden />
            <span className={collapsed ? "sr-only" : "flex-1 truncate"}>{tab.label}</span>
            {!collapsed && count > 0 && (
              <span className="rounded-full border border-sw-line px-1.5 font-mono text-xs">{count}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

function Breadcrumb({ workspaceName }: { workspaceName: string }) {
  const pathname = usePathname();
  const [, , tabId = "", subId = ""] = pathname.split("/");
  const view = findView(tabId, subId);
  return (
    <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
      <ol className="flex items-center gap-2 truncate text-sm text-sw-muted">
        <li className="hidden sm:block">{workspaceName}</li>
        {view && (
          <>
            <li aria-hidden className="hidden sm:block">›</li>
            <li>{view.tab.label}</li>
            <li aria-hidden>›</li>
            <li aria-current="page" className="truncate text-sw-fg">{view.sub.label}</li>
          </>
        )}
      </ol>
    </nav>
  );
}

export function AppShell({ role, workspaceName, children }: { role: Role; workspaceName: string; children: React.ReactNode }) {
  const collapsed = useAppStore((s) => s.sidebarCollapsed);
  const mobileOpen = useAppStore((s) => s.mobileNavOpen);
  const theme = useAppStore((s) => s.theme);
  const toggleSidebar = useAppStore((s) => s.toggleSidebar);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const setMobileNav = useAppStore((s) => s.setMobileNav);
  const setPalette = useAppStore((s) => s.setPalette);

  useShellShortcuts(role);
  useEffect(() => { void useAppStore.persist.rehydrate(); }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    return () => {
      delete document.documentElement.dataset.theme;
    };
  }, [theme]);

  const iconButton = "inline-flex h-9 w-9 items-center justify-center rounded-md border border-sw-line hover:border-sw-active";

  return (
    <RoleProvider role={role}>
      <div data-theme={theme} className="app-root flex">
        <a href="#app-content" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:bg-sw-panel focus:p-2">
          Skip to content
        </a>
        <aside className={`sticky top-0 hidden h-dvh shrink-0 overflow-y-auto border-r border-sw-line transition-[width] lg:block ${collapsed ? "w-16" : "w-60"}`}>
          <Link href="/" className="flex h-14 items-center justify-center border-b border-sw-line font-mono text-sm text-sw-accent">
            {collapsed ? "BP" : "BLUEPRINT // OPS"}
          </Link>
          <SidebarLinks role={role} collapsed={collapsed} />
        </aside>

        {mobileOpen && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <button aria-label="Close menu" className="absolute inset-0 bg-[#11181c]/60" onClick={() => setMobileNav(false)} />
            <div className="relative h-full w-64 border-r border-sw-line bg-sw-panel">
              <button aria-label="Close menu" className={`${iconButton} m-2`} onClick={() => setMobileNav(false)}>
                <X className="h-4 w-4" />
              </button>
              <SidebarLinks role={role} collapsed={false} />
            </div>
          </div>
        )}

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-30 border-b border-sw-line bg-sw-bg">
            <div className="flex h-14 items-center gap-3 px-3 lg:px-6">
              <button aria-label="Open menu" className={`${iconButton} lg:hidden`} onClick={() => setMobileNav(true)}>
                <Menu className="h-4 w-4" />
              </button>
              <button aria-label="Toggle sidebar" className={`${iconButton} hidden lg:inline-flex`} onClick={toggleSidebar}>
                <PanelLeft className="h-4 w-4" />
              </button>
              <Breadcrumb workspaceName={workspaceName} />
              <button onClick={() => setPalette(true)} className="flex h-9 items-center gap-2 rounded-md border border-sw-line px-3 text-sm text-sw-muted hover:border-sw-active">
                <Search className="h-4 w-4" aria-hidden />
                <span className="hidden md:inline">Search</span>
                <kbd className="hidden font-mono text-xs md:inline">⌘K</kbd>
              </button>
              <span className="hidden rounded-full border border-sw-line px-2 py-1 font-mono text-xs uppercase sm:inline">{role}</span>
              <button aria-label="Toggle theme" className={iconButton} onClick={toggleTheme}>
                {theme === "orbital" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>
            <TabSubtabNav />
          </header>
          <main id="app-content" tabIndex={-1} className="mx-auto w-full max-w-[1600px] p-3 lg:p-6">
            {children}
          </main>
        </div>
        <CommandPalette />
      </div>
    </RoleProvider>
  );
}
