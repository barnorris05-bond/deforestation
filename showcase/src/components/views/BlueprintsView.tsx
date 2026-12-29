"use client";
import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Plus, Trash2 } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { SlideOverDrawer } from "@/components/ui/SlideOverDrawer";
import { api } from "@/lib/apiClient";
import { keys } from "@/lib/queryKeys";
import { diffStats, lineDiff } from "@/lib/lineDiff";
import type { ProjectDto } from "@/hooks/useProjects";
import { useRoleGate } from "@/hooks/useRoleGate";
import { useTabQuerySync } from "@/hooks/useTabQuerySync";
import {
  BTN, BTN_DANGER, BTN_PRIMARY, CARD, FilteredEmpty, INPUT, RowsSkeleton, StaleStamp, ViewError, errorParts,
} from "./viewState";

interface VersionMeta { id: string; semver: string; sha256: string; authorId: string; createdAt: string }
interface VersionFull extends VersionMeta { markdown: string }
const SEMVER = /^\d+\.\d+\.\d+$/;

function nextSemver(semver: string): string {
  const [major, minor, patch] = semver.split(".").map((part) => Number(part));
  return `${major}.${minor}.${(Number.isFinite(patch) ? patch : 0) + 1}`;
}

function Body() {
  const { get, setParams } = useTabQuerySync();
  const { can } = useRoleGate();
  const canWrite = can("project:write");
  const client = useQueryClient();
  const projectParam = get("project");
  const item = get("item");
  const base = get("base");
  const head = get("head");
  const [drawerMode, setDrawerMode] = useState<"create" | "restore" | null>(null);
  const [semver, setSemver] = useState("");
  const [markdown, setMarkdown] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const projectsQuery = useQuery({
    queryKey: ["projects", "picker"],
    queryFn: ({ signal }) => api<ProjectDto[]>("projects?limit=100", { signal }),
  });
  const projects = projectsQuery.data?.data ?? [];
  const project = projects.find((p) => p.id === projectParam) ?? projects[0] ?? null;
  const projectId = project?.id ?? null;

  const listQuery = useQuery({
    queryKey: keys.blueprints(projectId ?? "none"),
    queryFn: ({ signal }) => api<VersionMeta[]>(`projects/${projectId}/blueprints`, { signal }),
    enabled: projectId !== null,
  });
  const versions = listQuery.data?.data ?? [];

  const selectedQuery = useQuery({
    queryKey: keys.blueprint(projectId ?? "none", item ?? "none"),
    queryFn: ({ signal }) => api<VersionFull>(`projects/${projectId}/blueprints/${item}`, { signal }),
    enabled: projectId !== null && item !== null,
  });
  const baseQuery = useQuery({
    queryKey: keys.blueprint(projectId ?? "none", base ?? "none"),
    queryFn: ({ signal }) => api<VersionFull>(`projects/${projectId}/blueprints/${base}`, { signal }),
    enabled: projectId !== null && base !== null,
  });
  const headQuery = useQuery({
    queryKey: keys.blueprint(projectId ?? "none", head ?? "none"),
    queryFn: ({ signal }) => api<VersionFull>(`projects/${projectId}/blueprints/${head}`, { signal }),
    enabled: projectId !== null && head !== null,
  });
  const selected = selectedQuery.data?.data ?? null;

  useEffect(() => {
    setConfirmDelete(false);
    createVersion.reset();
    deleteVersion.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, item]);

  const invalidate = () => {
    if (projectId) void client.invalidateQueries({ queryKey: keys.blueprints(projectId) });
  };
  const createVersion = useMutation({
    mutationFn: (body: { semver: string; markdown: string }) =>
      api<VersionFull>(`projects/${projectId}/blueprints`, { method: "POST", json: body }),
    onSuccess: (result) => {
      invalidate();
      setDrawerMode(null);
      setFormError(null);
      setParams({ item: result.data.id });
    },
  });
  const deleteVersion = useMutation({
    mutationFn: (versionId: string) => api<null>(`projects/${projectId}/blueprints/${versionId}`, { method: "DELETE" }),
    onSuccess: () => {
      invalidate();
      setParams({
        item: null,
        base: base === item ? null : base,
        head: head === item ? null : head,
      });
    },
  });

  const openCreate = () => {
    createVersion.reset();
    setFormError(null);
    setSemver("");
    setMarkdown("");
    setDrawerMode("create");
  };
  const openRestore = () => {
    if (!selected) return;
    createVersion.reset();
    setFormError(null);
    setSemver(nextSemver(selected.semver));
    setMarkdown(selected.markdown);
    setDrawerMode("restore");
  };
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    if (!SEMVER.test(semver.trim())) return setFormError("Semver must match MAJOR.MINOR.PATCH, for example 1.0.0.");
    if (!markdown.trim()) return setFormError("Markdown is required.");
    if (markdown.length > 2_000_000) return setFormError("Markdown must be 2,000,000 characters or fewer.");
    createVersion.mutate({ semver: semver.trim(), markdown });
  };

  const diffLines = useMemo(() => {
    const before = baseQuery.data?.data;
    const after = headQuery.data?.data;
    if (!before || !after) return null;
    return lineDiff(before.markdown, after.markdown);
  }, [baseQuery.data, headQuery.data]);
  const stats = diffLines ? diffStats(diffLines) : null;

  const download = () => {
    if (!selected || !projectId) return;
    const blob = new Blob([selected.markdown], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `blueprint-${projectId}-${selected.semver}.md`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const createParts = createVersion.error ? errorParts(createVersion.error) : null;
  const deleteParts = deleteVersion.error ? errorParts(deleteVersion.error) : null;
  const compareError = baseQuery.error ?? headQuery.error;

  if (projectsQuery.isPending) {
    return (
      <div aria-busy="true" aria-label="Loading blueprints" className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-4"><RowsSkeleton rows={6} /></div>
        <div className="lg:col-span-8"><RowsSkeleton rows={10} /></div>
      </div>
    );
  }
  if (projectsQuery.isError) return <ViewError error={projectsQuery.error} onRetry={() => void projectsQuery.refetch()} />;
  if (projects.length === 0 || !project) {
    return (
      <EmptyState
        title="No projects yet."
        description="Create a project before saving blueprint versions."
        action={<Link href="/app/projects/grid" className={BTN_PRIMARY}>Go to projects</Link>}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs uppercase tracking-wide text-sw-muted" htmlFor="blueprint-project">
            Project
          </label>
          <select
            id="blueprint-project"
            className={`${INPUT} max-w-xs`}
            value={project.id}
            onChange={(event) => setParams({ project: event.target.value, item: null, base: null, head: null })}
          >
            {projects.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </select>
          {canWrite ? (
            <button type="button" className={BTN_PRIMARY} onClick={openCreate}>
              <Plus className="h-3.5 w-3.5" aria-hidden /> Create version
            </button>
          ) : (
            <span className="font-mono text-xs text-sw-muted">Read-only · requires project:write</span>
          )}
        </div>
        <StaleStamp updatedAt={listQuery.dataUpdatedAt} intervalMs={30_000} />
      </div>

      {listQuery.isPending ? (
        <div aria-busy="true" aria-label="Loading blueprints" className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-4"><RowsSkeleton rows={6} /></div>
          <div className="lg:col-span-8"><RowsSkeleton rows={10} /></div>
        </div>
      ) : listQuery.isError ? (
        <ViewError error={listQuery.error} onRetry={() => void listQuery.refetch()} />
      ) : versions.length === 0 ? (
        <EmptyState
          title="No versions saved."
          description="Create the first blueprint version for this project."
          action={
            canWrite ? (
              <button type="button" className={BTN_PRIMARY} onClick={openCreate}>
                Create first version
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-12">
          <section className={`${CARD} lg:col-span-4`} aria-labelledby="version-list-heading">
            <h2 id="version-list-heading" className="text-sm font-medium">
              Versions
            </h2>
            <ul className="mt-3 space-y-2">
              {versions.map((version) => {
                const active = version.id === item;
                return (
                  <li key={version.id}>
                    <button
                      type="button"
                      aria-current={active ? "true" : undefined}
                      onClick={() => setParams({ item: version.id }, "push")}
                      className={`w-full rounded-md border p-2 text-left ${
                        active ? "border-sw-active bg-sw-surface" : "border-sw-line hover:border-sw-active"
                      }`}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-mono text-sm text-sw-fg">v{version.semver}</span>
                        <span className="font-mono text-xs text-sw-muted">{new Date(version.createdAt).toLocaleDateString()}</span>
                      </span>
                      <span className="mt-1 block truncate font-mono text-xs text-sw-muted">
                        {version.sha256.slice(0, 16)}… · {version.authorId}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          <div className="space-y-4 lg:col-span-8">
            <section className={CARD} aria-labelledby="compare-heading">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="compare-heading" className="text-sm font-medium">
                  Compare versions
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="text-xs text-sw-muted" htmlFor="diff-base">
                    Base
                    <select
                      id="diff-base"
                      className={`${INPUT} ml-2 h-8`}
                      value={base ?? ""}
                      onChange={(event) => setParams({ base: event.target.value || null })}
                    >
                      <option value="">Select base…</option>
                      {versions.map((version) => (
                        <option key={version.id} value={version.id}>
                          v{version.semver}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs text-sw-muted" htmlFor="diff-head">
                    Head
                    <select
                      id="diff-head"
                      className={`${INPUT} ml-2 h-8`}
                      value={head ?? ""}
                      onChange={(event) => setParams({ head: event.target.value || null })}
                    >
                      <option value="">Select head…</option>
                      {versions.map((version) => (
                        <option key={version.id} value={version.id}>
                          v{version.semver}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
              <div className="mt-3">
                {base && head && base === head ? (
                  <p className="text-sm text-sw-fg2">Select two different versions to compare.</p>
                ) : compareError ? (
                  <ViewError
                    error={compareError}
                    onRetry={() => {
                      void baseQuery.refetch();
                      void headQuery.refetch();
                    }}
                  />
                ) : baseQuery.isFetching || headQuery.isFetching ? (
                  <RowsSkeleton rows={6} />
                ) : diffLines && stats ? (
                  <>
                    <p className="font-mono text-xs text-sw-muted">
                      {stats.added} lines added · {stats.removed} lines removed ·{" "}
                      {baseQuery.data?.data ? `v${baseQuery.data.data.semver}` : "base"} → {headQuery.data?.data ? `v${headQuery.data.data.semver}` : "head"}
                    </p>
                    <pre className="mt-2 max-h-[28rem] overflow-auto rounded-md border border-sw-line bg-sw-surface p-3 font-mono text-xs leading-relaxed">
                      {diffLines.map((line, index) => (
                        <span
                          key={index}
                          className={`block whitespace-pre-wrap break-words ${
                            line.kind === "add" ? "text-sw-accent" : line.kind === "del" ? "text-sw-alert" : "text-sw-fg2"
                          }`}
                        >
                          {line.kind === "add" ? "+ " : line.kind === "del" ? "- " : "  "}
                          {line.text}
                        </span>
                      ))}
                    </pre>
                  </>
                ) : (
                  <p className="text-sm text-sw-fg2">
                    {base || head ? "Select both a base and a head version to compare." : "Pick a base and a head version to see a line diff."}
                  </p>
                )}
              </div>
            </section>

            <section className={`${CARD} space-y-3`} aria-labelledby="preview-heading">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="preview-heading" className="text-sm font-medium">
                  Version preview
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="sr-only" htmlFor="export-format">
                    Export format
                  </label>
                  <select id="export-format" className={`${INPUT} h-8`} value="markdown" onChange={() => undefined}>
                    <option value="markdown">Markdown (.md)</option>
                  </select>
                  <button type="button" className={BTN} onClick={download} disabled={!selected}>
                    <Download className="h-3.5 w-3.5" aria-hidden /> Download
                  </button>
                </div>
              </div>
              {!item ? (
                <FilteredEmpty label="Select a version to preview its markdown." onClear={() => setParams({ item: null })} />
              ) : selectedQuery.isPending ? (
                <RowsSkeleton rows={8} />
              ) : selectedQuery.isError ? (
                <ViewError error={selectedQuery.error} onRetry={() => void selectedQuery.refetch()} />
              ) : selected ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-mono text-xs text-sw-muted">
                      v{selected.semver} · sha256 {selected.sha256.slice(0, 24)}… · {new Date(selected.createdAt).toLocaleString()}
                    </p>
                    {canWrite && (
                      <div className="flex flex-wrap gap-2">
                        <button type="button" className={BTN} onClick={openRestore}>
                          Restore as new version
                        </button>
                        {confirmDelete ? (
                          <>
                            <button
                              type="button"
                              className={BTN_DANGER}
                              disabled={deleteVersion.isPending}
                              onClick={() => deleteVersion.mutate(selected.id)}
                            >
                              {deleteVersion.isPending ? "Deleting…" : "Confirm delete"}
                            </button>
                            <button type="button" className={BTN} onClick={() => setConfirmDelete(false)}>
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button type="button" className={BTN_DANGER} onClick={() => setConfirmDelete(true)}>
                            <Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  {deleteParts && (
                    <p role="alert" className="font-mono text-xs text-sw-alert">
                      {deleteParts.message} · Code {deleteParts.code}
                      {deleteParts.requestId ? ` · Request ID ${deleteParts.requestId}` : ""}
                    </p>
                  )}
                  <pre className="max-h-[26rem] overflow-auto whitespace-pre-wrap break-words rounded-md border border-sw-line bg-sw-surface p-3 font-mono text-xs">
                    {selected.markdown}
                  </pre>
                </>
              ) : (
                <p className="text-sm text-sw-fg2">Select a version from the list to preview its markdown.</p>
              )}
            </section>
          </div>
        </div>
      )}

      <SlideOverDrawer
        open={drawerMode !== null}
        title={drawerMode === "restore" ? "Restore as new version" : "Create blueprint version"}
        onClose={() => setDrawerMode(null)}
      >
        {drawerMode !== null && (
          <form className="space-y-3" onSubmit={submit}>
            <label className="block text-sm">
              Semver
              <input
                className={`${INPUT} mt-1 w-full font-mono`}
                value={semver}
                onChange={(event) => setSemver(event.target.value)}
                placeholder="1.0.0"
                required
              />
            </label>
            <label className="block text-sm">
              Markdown
              <textarea
                className="mt-1 min-h-[18rem] w-full rounded-md border border-sw-line bg-transparent p-3 font-mono text-xs"
                value={markdown}
                onChange={(event) => setMarkdown(event.target.value)}
                required
              />
            </label>
            {formError && <p role="alert" className="font-mono text-xs text-sw-alert">{formError}</p>}
            {createParts && (
              <div role="alert" className="rounded-md border border-sw-alert p-3 font-mono text-xs">
                <p className="text-sw-alert">{createParts.message}</p>
                <p className="mt-1 text-sw-muted">
                  Code {createParts.code}
                  {createParts.requestId ? ` · Request ID ${createParts.requestId}` : ""}
                </p>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <button type="submit" className={BTN_PRIMARY} disabled={createVersion.isPending}>
                {createVersion.isPending ? "Saving…" : drawerMode === "restore" ? "Save restored version" : "Save version"}
              </button>
              <button type="button" className={BTN} onClick={() => setDrawerMode(null)}>
                Cancel
              </button>
            </div>
          </form>
        )}
      </SlideOverDrawer>
    </div>
  );
}

export function BlueprintsView() {
  return (
    <Suspense
      fallback={
        <div aria-busy="true" aria-label="Loading blueprints" className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-4"><RowsSkeleton rows={6} /></div>
          <div className="lg:col-span-8"><RowsSkeleton rows={10} /></div>
        </div>
      }
    >
      <Body />
    </Suspense>
  );
}
