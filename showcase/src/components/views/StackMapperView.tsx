"use client";
import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Plus, Trash2 } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { SlideOverDrawer } from "@/components/ui/SlideOverDrawer";
import { REPOS } from "@/config/repoCatalog";
import { api } from "@/lib/apiClient";
import { keys } from "@/lib/queryKeys";
import type { ProjectDto } from "@/hooks/useProjects";
import { useRoleGate } from "@/hooks/useRoleGate";
import { useTabQuerySync } from "@/hooks/useTabQuerySync";
import {
  BTN, BTN_PRIMARY, CARD, FilteredEmpty, INPUT, RowsSkeleton, StaleStamp, ViewError, errorParts,
} from "./viewState";

type StackRole = "core" | "support" | "evaluate";
interface StackItem { repo: string; role: StackRole; notes: string }
interface StackRecord { id: string; version: number; config: { items: StackItem[] } }
const ROLES: StackRole[] = ["core", "support", "evaluate"];
const CATEGORIES = Array.from(new Set(REPOS.map((entry) => entry.category)));

function Body() {
  const { get, setParams } = useTabQuerySync();
  const { can } = useRoleGate();
  const canWrite = can("project:write");
  const client = useQueryClient();
  const projectParam = get("project");
  const category = get("category") ?? "All";
  const q = get("q") ?? "";
  const detailRepo = get("item");
  const [draft, setDraft] = useState<StackItem[] | null>(null);

  const projectsQuery = useQuery({
    queryKey: ["projects", "picker"],
    queryFn: ({ signal }) => api<ProjectDto[]>("projects?limit=100", { signal }),
  });
  const projects = projectsQuery.data?.data ?? [];
  const project = projects.find((p) => p.id === projectParam) ?? projects[0] ?? null;
  const projectId = project?.id ?? null;

  const configQuery = useQuery({
    queryKey: keys.projectConfig(projectId ?? "none", "stack"),
    queryFn: ({ signal }) => api<StackRecord | null>(`projects/${projectId}/config/stack`, { signal }),
    enabled: projectId !== null,
  });
  const record = configQuery.data?.data ?? null;
  const serverItems = record?.config.items ?? [];
  const items = draft ?? serverItems;

  useEffect(() => {
    setDraft(null);
    save.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  const save = useMutation({
    mutationFn: (next: StackItem[]) =>
      api<StackRecord>(`projects/${projectId}/config/stack`, {
        method: "PATCH",
        json: { version: record?.version ?? 0, config: { items: next } },
      }),
    onSuccess: () => {
      setDraft(null);
      if (projectId) void client.invalidateQueries({ queryKey: keys.projectConfig(projectId, "stack") });
    },
  });
  const apply = (next: StackItem[]) => {
    setDraft(next);
    save.mutate(next);
  };

  const filteredRepos = useMemo(() => {
    const term = q.trim().toLowerCase();
    return REPOS.filter(
      (entry) => (category === "All" || entry.category === category) && (!term || entry.repo.toLowerCase().includes(term)),
    );
  }, [category, q]);

  const selectedRepo = detailRepo ? REPOS.find((entry) => entry.repo === detailRepo) ?? null : null;
  const hasFilters = category !== "All" || q.trim() !== "";
  const saveParts = save.error ? errorParts(save.error) : null;

  const exportStack = () => {
    if (!project) return;
    const blob = new Blob([JSON.stringify({ projectId: project.id, items }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `stack-${project.id}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  if (projectsQuery.isPending) {
    return (
      <div aria-busy="true" aria-label="Loading stack mapper" className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-3"><RowsSkeleton rows={8} /></div>
        <div className="lg:col-span-6"><RowsSkeleton rows={8} /></div>
        <div className="lg:col-span-3"><RowsSkeleton rows={5} /></div>
      </div>
    );
  }
  if (projectsQuery.isError) return <ViewError error={projectsQuery.error} onRetry={() => void projectsQuery.refetch()} />;
  if (projects.length === 0 || !project) {
    return (
      <EmptyState
        title="No projects yet."
        description="Create a project before mapping repositories to its stack."
        action={
          <Link href="/app/projects/grid" className={BTN_PRIMARY}>
            Go to projects
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs uppercase tracking-wide text-sw-muted" htmlFor="stack-project">
            Project
          </label>
          <select
            id="stack-project"
            className={`${INPUT} max-w-xs`}
            value={project.id}
            onChange={(event) => setParams({ project: event.target.value, item: null, category: null, q: null })}
          >
            {projects.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </select>
          <button type="button" className={BTN} onClick={exportStack} disabled={items.length === 0}>
            Export stack JSON
          </button>
          {!canWrite && <span className="font-mono text-xs text-sw-muted">Read-only · requires project:write</span>}
        </div>
        <StaleStamp updatedAt={configQuery.dataUpdatedAt} intervalMs={30_000} />
      </div>

      {saveParts && (
        <div role="alert" className="flex flex-wrap items-center gap-2 rounded-md border border-sw-alert p-3 font-mono text-xs">
          <span className="text-sw-alert">{saveParts.message}</span>
          <span className="text-sw-muted">
            Code {saveParts.code}
            {saveParts.requestId ? ` · Request ID ${saveParts.requestId}` : ""}
          </span>
          <span className="text-sw-muted">Selection retained.</span>
          <button type="button" className={BTN} onClick={() => save.mutate(items)} disabled={save.isPending}>
            Retry save
          </button>
          {saveParts.code === "VERSION_CONFLICT" && (
            <button
              type="button"
              className={BTN}
              onClick={() => {
                setDraft(null);
                save.reset();
                void configQuery.refetch();
              }}
            >
              Load saved stack
            </button>
          )}
        </div>
      )}

      {configQuery.isPending ? (
        <div aria-busy="true" aria-label="Loading stack" className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-3"><RowsSkeleton rows={8} /></div>
          <div className="lg:col-span-6"><RowsSkeleton rows={8} /></div>
          <div className="lg:col-span-3"><RowsSkeleton rows={5} /></div>
        </div>
      ) : configQuery.isError ? (
        <ViewError error={configQuery.error} onRetry={() => void configQuery.refetch()} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-12">
          <nav aria-label="Repository categories" className={`${CARD} lg:col-span-3`}>
            <h2 className="text-sm font-medium">Categories</h2>
            <ul className="mt-2 space-y-1">
              {["All", ...CATEGORIES].map((name) => (
                <li key={name}>
                  <button
                    type="button"
                    aria-pressed={category === name}
                    onClick={() => setParams({ category: name === "All" ? null : name })}
                    className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-sm ${
                      category === name ? "bg-sw-surface text-sw-fg" : "text-sw-fg2 hover:bg-sw-surface"
                    }`}
                  >
                    <span className="truncate">{name}</span>
                    <span className="font-mono text-xs text-sw-muted">
                      {name === "All" ? REPOS.length : REPOS.filter((entry) => entry.category === name).length}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </nav>

          <section className={`${CARD} lg:col-span-6`} aria-labelledby="repo-list-heading">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="repo-list-heading" className="text-sm font-medium">
                Repositories
              </h2>
              <input
                type="search"
                aria-label="Search repositories"
                placeholder="Search 100 repos"
                value={q}
                onChange={(event) => setParams({ q: event.target.value })}
                className={`${INPUT} w-48`}
              />
            </div>
            {filteredRepos.length === 0 ? (
              <div className="mt-3">
                <FilteredEmpty label="No repositories match these filters." onClear={() => setParams({ category: null, q: null })} />
              </div>
            ) : (
              <ul className="mt-3 max-h-[32rem] divide-y divide-sw-line overflow-y-auto text-sm">
                {filteredRepos.map((entry) => {
                  const mapped = items.some((item) => item.repo === entry.repo);
                  return (
                    <li key={entry.repo} className="flex items-center justify-between gap-2 py-2">
                      <button
                        type="button"
                        className="min-w-0 truncate text-left font-mono text-xs hover:text-sw-accent"
                        onClick={() => setParams({ item: entry.repo }, "push")}
                      >
                        {entry.repo}
                        <span className="ml-2 font-sans text-sw-muted">{entry.category}</span>
                      </button>
                      {mapped ? (
                        <span className="shrink-0 font-mono text-xs text-sw-accent">Added</span>
                      ) : (
                        <button
                          type="button"
                          className={`${BTN} shrink-0`}
                          disabled={!canWrite || save.isPending}
                          onClick={() => apply([...items, { repo: entry.repo, role: "core", notes: "" }])}
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden /> Add
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className={`${CARD} lg:col-span-3`} aria-labelledby="stack-panel-heading">
            <h2 id="stack-panel-heading" className="text-sm font-medium">
              Selected stack
            </h2>
            <p className="mt-1 text-xs text-sw-muted">{items.length} of 100 repositories mapped.</p>
            {items.length === 0 ? (
              <div className="mt-3">
                <EmptyState
                  title="No repositories mapped."
                  description="Browse the catalog and add repositories for this project."
                  action={
                    hasFilters ? (
                      <button type="button" className={BTN} onClick={() => setParams({ category: null, q: null })}>
                        Browse catalog
                      </button>
                    ) : undefined
                  }
                />
              </div>
            ) : (
              <ul className="mt-3 space-y-3">
                {items.map((item, index) => (
                  <li key={item.repo} className="space-y-2 rounded-md border border-sw-line p-2">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        className="min-w-0 break-all text-left font-mono text-xs hover:text-sw-accent"
                        onClick={() => setParams({ item: item.repo }, "push")}
                      >
                        {item.repo}
                      </button>
                      {canWrite && (
                        <button
                          type="button"
                          aria-label={`Remove ${item.repo}`}
                          className="shrink-0 rounded-md border border-sw-line p-1 text-sw-alert disabled:opacity-40"
                          disabled={save.isPending}
                          onClick={() => apply(items.filter((_, i) => i !== index))}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden />
                        </button>
                      )}
                    </div>
                    <label className="block text-xs text-sw-muted">
                      Role
                      <select
                        className={`${INPUT} mt-1 h-8 w-full`}
                        value={item.role}
                        disabled={!canWrite || save.isPending}
                        onChange={(event) =>
                          apply(items.map((row, i) => (i === index ? { ...row, role: event.target.value as StackRole } : row)))
                        }
                      >
                        {ROLES.map((role) => (
                          <option key={role} value={role}>
                            {role}
                          </option>
                        ))}
                      </select>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      <SlideOverDrawer open={selectedRepo !== null} title={selectedRepo?.repo ?? ""} onClose={() => setParams({ item: null })}>
        {selectedRepo && (
          <div className="space-y-4 text-sm">
            <dl className="grid grid-cols-[7rem_1fr] gap-2">
              <dt className="text-sw-muted">Category</dt>
              <dd>{selectedRepo.category}</dd>
              <dt className="text-sw-muted">Repository</dt>
              <dd className="break-all font-mono text-xs">{selectedRepo.repo}</dd>
            </dl>
            <a href={selectedRepo.url} target="_blank" rel="noopener noreferrer" className={`${BTN_PRIMARY} inline-flex`}>
              Open on GitHub <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            </a>
            <p className="rounded-md border border-sw-line p-3 text-xs text-sw-fg2">
              Verify this repository&apos;s license and maintenance status before adding it to a client stack.
            </p>
            {!items.some((item) => item.repo === selectedRepo.repo) && (
              <button
                type="button"
                className={BTN}
                disabled={!canWrite || save.isPending}
                onClick={() => apply([...items, { repo: selectedRepo.repo, role: "core", notes: "" }])}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden /> Add to stack
              </button>
            )}
          </div>
        )}
      </SlideOverDrawer>
    </div>
  );
}

export function StackMapperView() {
  return (
    <Suspense
      fallback={
        <div aria-busy="true" aria-label="Loading stack mapper" className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-3"><RowsSkeleton rows={8} /></div>
          <div className="lg:col-span-6"><RowsSkeleton rows={8} /></div>
          <div className="lg:col-span-3"><RowsSkeleton rows={5} /></div>
        </div>
      }
    >
      <Body />
    </Suspense>
  );
}
