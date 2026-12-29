"use client";
import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, RefreshCw, Trash2 } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { SlideOverDrawer } from "@/components/ui/SlideOverDrawer";
import { api } from "@/lib/apiClient";
import { keys } from "@/lib/queryKeys";
import { useMoveProject, useProjects, type ProjectDto } from "@/hooks/useProjects";
import { useRoleGate } from "@/hooks/useRoleGate";
import { useTabQuerySync } from "@/hooks/useTabQuerySync";
import {
  BTN, BTN_DANGER, BTN_PRIMARY, CARD, CardsSkeleton, FilteredEmpty, INPUT, StaleStamp, ViewError, errorParts,
} from "./viewState";

type ProjectStatus = ProjectDto["status"];
const STATUSES: ProjectStatus[] = ["discovery", "build", "verify", "shipped"];
const STATUS_LABEL: Record<ProjectStatus, string> = { discovery: "Discovery", build: "Build", verify: "Verify", shipped: "Shipped" };
const SORTS = ["updatedAt:desc", "updatedAt:asc", "name:asc", "name:desc", "status:asc", "mode:asc"] as const;

function sortProjects(rows: ProjectDto[], sort: string): ProjectDto[] {
  const [field, dir] = sort.split(":");
  const sign = dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    if (field === "name") return a.name.localeCompare(b.name) * sign;
    if (field === "status") return STATUSES.indexOf(a.status) - STATUSES.indexOf(b.status) || a.name.localeCompare(b.name);
    if (field === "mode") return (a.mode - b.mode) * sign || a.name.localeCompare(b.name);
    const diff = new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime();
    return diff ? diff * sign : a.id.localeCompare(b.id) * sign;
  });
}

function Body() {
  const { get, setParams } = useTabQuerySync();
  const { can } = useRoleGate();
  const canWrite = can("project:write");
  const client = useQueryClient();
  const q = get("q") ?? "";
  const view = get("view") === "kanban" ? "kanban" : "grid";
  const sort = SORTS.includes((get("sort") ?? "") as (typeof SORTS)[number]) ? (get("sort") as string) : "updatedAt:desc";
  const item = get("item");
  const [dragId, setDragId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [mode, setMode] = useState("4");
  const [theme, setTheme] = useState("orbital");
  const [status, setStatus] = useState<ProjectStatus>("discovery");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const query = useProjects(q);
  const move = useMoveProject(q);
  const projects = useMemo(() => query.data?.pages.flatMap((page) => page.data) ?? [], [query.data]);
  const sorted = useMemo(() => sortProjects(projects, sort), [projects, sort]);

  const creating = item === "new";
  const editing = useMemo(
    () => (creating ? null : projects.find((project) => project.id === item) ?? null),
    [creating, projects, item],
  );
  const drawerOpen = creating || editing !== null;

  useEffect(() => {
    if (creating) {
      setName("");
      setMode("4");
      setTheme("orbital");
      setStatus("discovery");
    } else if (editing) {
      setName(editing.name);
      setMode(String(editing.mode));
      setTheme(editing.theme);
      setStatus(editing.status);
    }
    setConfirmDelete(false);
    createProject.reset();
    patchProject.reset();
    deleteProject.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item]);

  const invalidate = () => void client.invalidateQueries({ queryKey: keys.allProjects });
  const createProject = useMutation({
    mutationFn: (body: { name: string; mode: number; theme: string }) => api<ProjectDto>("projects", { method: "POST", json: body }),
    onSuccess: () => {
      invalidate();
      setParams({ item: null });
    },
  });
  const patchProject = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Record<string, unknown> }) =>
      api<ProjectDto>(`projects/${id}`, { method: "PATCH", json: body }),
    onSuccess: () => {
      invalidate();
      setParams({ item: null });
    },
  });
  const deleteProject = useMutation({
    mutationFn: (id: string) => api<null>(`projects/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      invalidate();
      setParams({ item: null });
    },
  });

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const parsedMode = Number(mode);
    if (!name.trim() || !Number.isInteger(parsedMode) || parsedMode < 1 || parsedMode > 7) return;
    if (creating) createProject.mutate({ name: name.trim(), mode: parsedMode, theme });
    else if (editing) {
      patchProject.mutate({
        id: editing.id,
        body: { version: editing.version, name: name.trim(), mode: parsedMode, theme, status },
      });
    }
  };

  const moveTo = (project: ProjectDto, next: ProjectStatus) => {
    if (next === project.status) return;
    move.mutate({ project, status: next });
  };

  const formError = creating ? createProject.error : editing ? patchProject.error : null;
  const formParts = formError ? errorParts(formError) : null;
  const moveParts = move.error ? errorParts(move.error) : null;

  const card = (project: ProjectDto) => (
    <article
      key={project.id}
      className={`${CARD} flex flex-col gap-2`}
      draggable={canWrite && view === "kanban"}
      onDragStart={(event) => {
        setDragId(project.id);
        event.dataTransfer.setData("text/project-id", project.id);
        event.dataTransfer.effectAllowed = "move";
      }}
      onDragEnd={() => setDragId(null)}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="min-w-0 break-words font-medium">{project.name}</h3>
        <span className="shrink-0 rounded-full border border-sw-line px-2 py-0.5 font-mono text-xs text-sw-muted">
          v{project.version}
        </span>
      </div>
      <p className="font-mono text-xs text-sw-muted">
        Mode {project.mode} · {project.theme}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full border border-sw-active px-2 py-0.5 font-mono text-xs text-sw-accent">
          {STATUS_LABEL[project.status]}
        </span>
        <span className="font-mono text-xs text-sw-muted">{new Date(project.updatedAt).toLocaleDateString()}</span>
      </div>
      {canWrite && (
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-2">
          <button type="button" className={BTN} onClick={() => setParams({ item: project.id }, "push")}>
            Edit
          </button>
          <label className="sr-only" htmlFor={`move-${project.id}`}>
            Move {project.name}
          </label>
          <select
            id={`move-${project.id}`}
            className={`${INPUT} h-8`}
            value={project.status}
            onChange={(event) => moveTo(project, event.target.value as ProjectStatus)}
          >
            {STATUSES.map((value) => (
              <option key={value} value={value}>
                Move to {STATUS_LABEL[value]}
              </option>
            ))}
          </select>
        </div>
      )}
    </article>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Layout" className="flex overflow-hidden rounded-md border border-sw-line">
            {(["grid", "kanban"] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={view === option}
                onClick={() => setParams({ view: option === "grid" ? null : option })}
                className={`px-3 py-1.5 text-sm capitalize ${view === option ? "bg-sw-surface text-sw-fg" : "text-sw-muted hover:text-sw-fg"}`}
              >
                {option}
              </button>
            ))}
          </div>
          <input
            type="search"
            aria-label="Search projects"
            placeholder="Search projects"
            value={q}
            onChange={(event) => setParams({ q: event.target.value })}
            className={`${INPUT} w-52`}
          />
          <label className="sr-only" htmlFor="project-sort">
            Sort projects
          </label>
          <select
            id="project-sort"
            className={INPUT}
            value={sort}
            onChange={(event) => setParams({ sort: event.target.value === "updatedAt:desc" ? null : event.target.value })}
          >
            <option value="updatedAt:desc">Newest update</option>
            <option value="updatedAt:asc">Oldest update</option>
            <option value="name:asc">Name A–Z</option>
            <option value="name:desc">Name Z–A</option>
            <option value="status:asc">Status</option>
            <option value="mode:asc">Mode</option>
          </select>
          <button type="button" className={BTN} onClick={() => void query.refetch()} disabled={query.isFetching}>
            <RefreshCw className={`h-3.5 w-3.5 ${query.isFetching ? "animate-spin motion-reduce:animate-none" : ""}`} aria-hidden />
            Refresh
          </button>
          {canWrite ? (
            <button type="button" className={BTN_PRIMARY} onClick={() => setParams({ item: "new" }, "push")}>
              <Plus className="h-3.5 w-3.5" aria-hidden /> New project
            </button>
          ) : (
            <span className="font-mono text-xs text-sw-muted">Read-only · requires project:write</span>
          )}
        </div>
        <StaleStamp updatedAt={query.dataUpdatedAt} intervalMs={30_000} />
      </div>

      {moveParts && (
        <div role="alert" className="flex flex-wrap items-center gap-2 rounded-md border border-sw-alert p-3 font-mono text-xs">
          <span className="text-sw-alert">{moveParts.message}</span>
          <span className="text-sw-muted">
            Code {moveParts.code}
            {moveParts.requestId ? ` · Request ID ${moveParts.requestId}` : ""}
          </span>
          <button type="button" className={BTN} onClick={() => void query.refetch()}>
            Reload
          </button>
        </div>
      )}

      {query.isPending ? (
        <div aria-busy="true" aria-label="Loading projects" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <CardsSkeleton count={6} />
        </div>
      ) : query.isError ? (
        <ViewError error={query.error} onRetry={() => void query.refetch()} />
      ) : sorted.length === 0 && q.trim() !== "" ? (
        <FilteredEmpty label="No projects match this search." onClear={() => setParams({ q: null })} />
      ) : sorted.length === 0 ? (
        <EmptyState
          title="No projects yet."
          description="Create a project to map its stack, engine and blueprint versions."
          action={
            canWrite ? (
              <button type="button" className={BTN_PRIMARY} onClick={() => setParams({ item: "new" }, "push")}>
                New project
              </button>
            ) : undefined
          }
        />
      ) : view === "grid" ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{sorted.map((project) => card(project))}</div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-4">
          {STATUSES.map((column) => {
            const rows = sorted.filter((project) => project.status === column);
            return (
              <section
                key={column}
                aria-label={`${STATUS_LABEL[column]} column`}
                onDragOver={(event) => {
                  if (canWrite) event.preventDefault();
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  const id = event.dataTransfer.getData("text/project-id") || dragId;
                  const project = sorted.find((p) => p.id === id);
                  setDragId(null);
                  if (project && canWrite) moveTo(project, column);
                }}
                className="space-y-3 rounded-lg border border-dashed border-sw-line p-3"
              >
                <header className="flex items-center justify-between">
                  <h2 className="text-sm font-medium">{STATUS_LABEL[column]}</h2>
                  <span className="font-mono text-xs text-sw-muted">{rows.length}</span>
                </header>
                {rows.length === 0 ? (
                  <p className="rounded-md border border-dashed border-sw-line p-4 text-center text-xs text-sw-muted">
                    No projects in {STATUS_LABEL[column]}.
                  </p>
                ) : (
                  rows.map((project) => card(project))
                )}
              </section>
            );
          })}
        </div>
      )}

      {query.hasNextPage && (
        <button type="button" className={BTN} onClick={() => void query.fetchNextPage()} disabled={query.isFetchingNextPage}>
          {query.isFetchingNextPage ? "Loading more…" : "Load more projects"}
        </button>
      )}

      <SlideOverDrawer
        open={drawerOpen}
        title={creating ? "New project" : editing ? `Edit ${editing.name}` : ""}
        onClose={() => setParams({ item: null })}
      >
        {(creating || editing) && (
          <form className="space-y-3" onSubmit={submit}>
            <label className="block text-sm">
              Name
              <input className={`${INPUT} mt-1 w-full`} value={name} onChange={(event) => setName(event.target.value)} required maxLength={120} />
            </label>
            <label className="block text-sm">
              Mode
              <select className={`${INPUT} mt-1 w-full`} value={mode} onChange={(event) => setMode(event.target.value)}>
                {[1, 2, 3, 4, 5, 6, 7].map((value) => (
                  <option key={value} value={value}>
                    Mode {value}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              Theme
              <select className={`${INPUT} mt-1 w-full`} value={theme} onChange={(event) => setTheme(event.target.value)}>
                <option value="orbital">orbital</option>
                <option value="editorial">editorial</option>
              </select>
            </label>
            {editing && (
              <label className="block text-sm">
                Status
                <select className={`${INPUT} mt-1 w-full`} value={status} onChange={(event) => setStatus(event.target.value as ProjectStatus)}>
                  {STATUSES.map((value) => (
                    <option key={value} value={value}>
                      {STATUS_LABEL[value]}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {editing && (
              <p className="font-mono text-xs text-sw-muted">Current version v{editing.version}. Saving increments the version.</p>
            )}
            {formParts && (
              <div role="alert" className="rounded-md border border-sw-alert p-3 font-mono text-xs">
                <p className="text-sw-alert">{formParts.message}</p>
                <p className="mt-1 text-sw-muted">
                  Code {formParts.code}
                  {formParts.requestId ? ` · Request ID ${formParts.requestId}` : ""}
                </p>
                {(creating ? createProject.error : patchProject.error) instanceof Error && formParts.code === "VERSION_CONFLICT" && (
                  <button
                    type="button"
                    className={`${BTN} mt-2`}
                    onClick={() => {
                      void client.invalidateQueries({ queryKey: keys.allProjects }).then(() => patchProject.reset());
                    }}
                  >
                    Reload projects
                  </button>
                )}
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                className={BTN_PRIMARY}
                disabled={createProject.isPending || patchProject.isPending}
              >
                {creating ? (createProject.isPending ? "Creating…" : "Create project") : patchProject.isPending ? "Saving…" : "Save changes"}
              </button>
              {editing && (
                <Link className={BTN} href={`/app/projects/stack?project=${encodeURIComponent(editing.id)}`}>
                  Open stack mapper
                </Link>
              )}
            </div>
            {editing && canWrite && (
              <div className="border-t border-sw-line pt-3">
                {confirmDelete ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm">Delete this project and its configuration?</span>
                    <button
                      type="button"
                      className={BTN_DANGER}
                      disabled={deleteProject.isPending}
                      onClick={() => deleteProject.mutate(editing.id)}
                    >
                      {deleteProject.isPending ? "Deleting…" : "Confirm delete"}
                    </button>
                    <button type="button" className={BTN} onClick={() => setConfirmDelete(false)}>
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button type="button" className={BTN_DANGER} onClick={() => setConfirmDelete(true)}>
                    <Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete project
                  </button>
                )}
                {deleteProject.error && (
                  <p role="alert" className="mt-2 font-mono text-xs text-sw-alert">
                    {errorParts(deleteProject.error).message} · Code {errorParts(deleteProject.error).code}
                  </p>
                )}
              </div>
            )}
          </form>
        )}
      </SlideOverDrawer>
    </div>
  );
}

export function ProjectsView() {
  return (
    <Suspense
      fallback={
        <div aria-busy="true" aria-label="Loading projects" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <CardsSkeleton count={6} />
        </div>
      }
    >
      <Body />
    </Suspense>
  );
}
