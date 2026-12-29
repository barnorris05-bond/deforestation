"use client";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { allowedSubtabs, allowedTabs, hrefFor } from "@/config/navigationConfig";
import { REPOS } from "@/config/repoCatalog";
import { SKILLS } from "@/config/skillCatalog";
import { useRoleGate } from "@/hooks/useRoleGate";
import { useAppStore } from "@/state/appStore";

interface Command { id: string; group: "Views" | "Skills" | "Repos"; label: string; hint: string; href: string }

function score(text: string, query: string): number {
  const hay = text.toLowerCase();
  const at = hay.indexOf(query);
  if (at >= 0) return 1000 - at - hay.length * 0.1;
  let pos = -1;
  let gaps = 0;
  for (const ch of query) {
    const next = hay.indexOf(ch, pos + 1);
    if (next < 0) return -1;
    gaps += next - pos - 1;
    pos = next;
  }
  return Math.max(0, 500 - gaps);
}

export function CommandPalette() {
  const open = useAppStore((s) => s.paletteOpen);
  return open ? <PaletteDialog /> : null;
}

function PaletteDialog() {
  const router = useRouter();
  const { role } = useRoleGate();
  const setPalette = useAppStore((s) => s.setPalette);
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const commands = useMemo<Command[]>(() => {
    const views: Command[] = allowedTabs(role).flatMap((tab) =>
      allowedSubtabs(tab, role).map((sub) => ({
        id: `view:${tab.id}/${sub.id}`, group: "Views" as const, label: sub.label, hint: tab.label, href: hrefFor(tab.id, sub.id),
      })),
    );
    const skills: Command[] = SKILLS.map((s) => ({
      id: `skill:${s.id}`, group: "Skills", label: s.slug, hint: s.category,
      href: `${hrefFor("agents", "catalog")}?item=${encodeURIComponent(s.slug)}`,
    }));
    const repos: Command[] = REPOS.map((r) => ({
      id: `repo:${r.repo}`, group: "Repos", label: r.repo, hint: r.category,
      href: `${hrefFor("projects", "stack")}?item=${encodeURIComponent(r.repo)}`,
    }));
    return [...views, ...skills, ...repos];
  }, [role]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands.filter((c) => c.group === "Views");
    return commands
      .map((c) => ({ c, s: score(`${c.label} ${c.hint}`, q) }))
      .filter((r) => r.s >= 0)
      .sort((a, b) => b.s - a.s)
      .slice(0, 30)
      .map((r) => r.c);
  }, [commands, query]);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    inputRef.current?.focus();
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
      previous?.focus();
    };
  }, []);

  useEffect(() => {
    listRef.current?.querySelector("[aria-selected='true']")?.scrollIntoView({ block: "nearest" });
  }, [cursor]);

  const run = (command: Command | undefined) => {
    if (!command) return;
    setPalette(false);
    router.push(command.href);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") setPalette(false);
    else if (e.key === "Tab") e.preventDefault();
    else if (e.key === "Enter") run(results[cursor]);
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      setCursor((c) => (results.length ? (c + step + results.length) % results.length : 0));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-[12vh]" onKeyDown={onKeyDown}>
      <button tabIndex={-1} aria-label="Close command palette" className="absolute inset-0 bg-[#11181c]/60" onClick={() => setPalette(false)} />
      <div role="dialog" aria-modal="true" aria-label="Command palette" className="relative w-full max-w-xl overflow-hidden rounded-lg border border-sw-line bg-sw-panel shadow-2xl">
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => { setQuery(e.target.value); setCursor(0); }}
          placeholder="Jump to a view, skill or repo"
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-results"
          aria-activedescendant={results[cursor] ? `cmd-${cursor}` : undefined}
          className="h-12 w-full border-b border-sw-line bg-transparent px-4 text-sm outline-none"
        />
        <ul id="palette-results" ref={listRef} role="listbox" className="max-h-[50vh] overflow-y-auto p-2">
          {results.map((command, i) => (
            <li
              key={command.id}
              id={`cmd-${i}`}
              role="option"
              aria-selected={i === cursor}
              onMouseMove={() => setCursor(i)}
              onClick={() => run(command)}
              className={`flex cursor-pointer items-center justify-between rounded-md px-3 py-2 text-sm ${i === cursor ? "bg-sw-surface text-sw-fg" : "text-sw-fg2"}`}
            >
              <span className="truncate">{command.label}</span>
              <span className="ml-3 shrink-0 font-mono text-xs text-sw-muted">{command.group} · {command.hint}</span>
            </li>
          ))}
          {results.length === 0 && <li className="px-3 py-6 text-center text-sm text-sw-muted">No matches for “{query}”.</li>}
        </ul>
      </div>
    </div>
  );
}
