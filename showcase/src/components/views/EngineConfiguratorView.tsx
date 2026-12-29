"use client";
import React, { Suspense, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { EmptyState } from "@/components/ui/EmptyState";
import { api } from "@/lib/apiClient";
import { keys } from "@/lib/queryKeys";
import type { ProjectDto } from "@/hooks/useProjects";
import { useRoleGate } from "@/hooks/useRoleGate";
import { useTabQuerySync } from "@/hooks/useTabQuerySync";
import {
  BTN, BTN_PRIMARY, CARD, ForbiddenState, INPUT, RowsSkeleton, StaleStamp, ViewError, errorParts,
} from "./viewState";

type Act = [number, number];
interface EngineConfig {
  mode: number;
  theme: "orbital" | "editorial";
  scrollVh: number;
  acts: [Act, Act, Act, Act];
  mobileScale: number;
  bloom: boolean;
}
interface EngineRecord { id: string; version: number; config: EngineConfig }

const DEFAULT_ENGINE: EngineConfig = {
  mode: 4,
  theme: "orbital",
  scrollVh: 560,
  acts: [
    [0, 0.22],
    [0.22, 0.48],
    [0.48, 0.74],
    [0.74, 1],
  ],
  mobileScale: 0.6,
  bloom: true,
};

function validate(config: EngineConfig): string[] {
  const errors: string[] = [];
  if (!Number.isInteger(config.mode) || config.mode < 1 || config.mode > 7) errors.push("Mode must be an integer from 1 to 7.");
  if (!Number.isInteger(config.scrollVh) || config.scrollVh < 500 || config.scrollVh > 600) errors.push("Scroll length must be an integer from 500 to 600 vh.");
  if (!Number.isFinite(config.mobileScale) || config.mobileScale < 0.1 || config.mobileScale > 1) errors.push("Mobile scale must be between 0.1 and 1.");
  config.acts.forEach((act, index) => {
    const [start, end] = act;
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end > 1) errors.push(`Act ${index + 1} must stay inside 0 to 1.`);
    else if (start >= end) errors.push(`Act ${index + 1} start must be less than its end.`);
  });
  return errors;
}

function Body() {
  const { get, setParams } = useTabQuerySync();
  const { can } = useRoleGate();
  const canWrite = can("project:write");
  const client = useQueryClient();
  const projectParam = get("project");
  const [draft, setDraft] = useState<EngineConfig | null>(null);

  const projectsQuery = useQuery({
    queryKey: ["projects", "picker"],
    queryFn: ({ signal }) => api<ProjectDto[]>("projects?limit=100", { signal }),
  });
  const projects = projectsQuery.data?.data ?? [];
  const project = projects.find((p) => p.id === projectParam) ?? projects[0] ?? null;
  const projectId = project?.id ?? null;

  const configQuery = useQuery({
    queryKey: keys.projectConfig(projectId ?? "none", "engine"),
    queryFn: ({ signal }) => api<EngineRecord | null>(`projects/${projectId}/config/engine`, { signal }),
    enabled: projectId !== null,
  });
  const record = configQuery.data?.data ?? null;
  const base = record?.config ?? DEFAULT_ENGINE;
  const effective = draft ?? base;
  const dirty = draft !== null && JSON.stringify(draft) !== JSON.stringify(base);
  const errors = validate(effective);

  useEffect(() => {
    setDraft(null);
    save.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  const save = useMutation({
    mutationFn: (config: EngineConfig) =>
      api<EngineRecord>(`projects/${projectId}/config/engine`, {
        method: "PATCH",
        json: { version: record?.version ?? 0, config },
      }),
    onSuccess: () => {
      setDraft(null);
      if (projectId) void client.invalidateQueries({ queryKey: keys.projectConfig(projectId, "engine") });
    },
  });

  if (!canWrite) return <ForbiddenState permission="project:write" />;

  if (projectsQuery.isPending) {
    return (
      <div aria-busy="true" aria-label="Loading engine configurator" className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-4"><RowsSkeleton rows={8} /></div>
        <div className="lg:col-span-8"><RowsSkeleton rows={6} /></div>
      </div>
    );
  }
  if (projectsQuery.isError) return <ViewError error={projectsQuery.error} onRetry={() => void projectsQuery.refetch()} />;
  if (projects.length === 0 || !project) {
    return (
      <EmptyState
        title="No projects yet."
        description="Create a project before configuring its visual engine."
        action={
          <Link href="/app/projects/grid" className={BTN_PRIMARY}>
            Go to projects
          </Link>
        }
      />
    );
  }

  const patch = (next: Partial<EngineConfig>) => setDraft({ ...effective, ...next });
  const setAct = (index: number, side: 0 | 1, value: number) =>
    patch({
      acts: effective.acts.map((act, i) => (i === index ? ((side === 0 ? [value, act[1]] : [act[0], value]) as Act) : act)) as [Act, Act, Act, Act],
    });
  const saveParts = save.error ? errorParts(save.error) : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs uppercase tracking-wide text-sw-muted" htmlFor="engine-project">
            Project
          </label>
          <select
            id="engine-project"
            className={`${INPUT} max-w-xs`}
            value={project.id}
            onChange={(event) => setParams({ project: event.target.value })}
          >
            {projects.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </select>
          <span className="rounded-full border border-sw-line px-2 py-1 font-mono text-xs text-sw-muted">
            {record ? `Version ${record.version}` : "Unsaved"}
          </span>
        </div>
        <StaleStamp updatedAt={configQuery.dataUpdatedAt} intervalMs={30_000} />
      </div>

      {configQuery.isPending ? (
        <div aria-busy="true" aria-label="Loading engine config" className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-4"><RowsSkeleton rows={8} /></div>
          <div className="lg:col-span-8"><RowsSkeleton rows={6} /></div>
        </div>
      ) : configQuery.isError ? (
        <ViewError error={configQuery.error} onRetry={() => void configQuery.refetch()} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-12">
          <div className={`${CARD} space-y-4 lg:col-span-4`}>
            {!record && (
              <p className="rounded-md border border-sw-line p-3 text-xs text-sw-fg2">
                No saved engine config yet. Adjust a field and save to create version 1.
              </p>
            )}
            <fieldset>
              <legend className="text-sm font-medium">Mode</legend>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {[1, 2, 3, 4, 5, 6, 7].map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={effective.mode === mode}
                    onClick={() => patch({ mode })}
                    className={`rounded-md border px-2 py-2 text-left text-xs ${
                      effective.mode === mode ? "border-sw-active bg-sw-surface text-sw-fg" : "border-sw-line text-sw-fg2 hover:border-sw-active"
                    }`}
                  >
                    <span className="block font-mono text-sm">Mode {mode}</span>
                    <span className="text-sw-muted">Engine layout variant {mode}.</span>
                  </button>
                ))}
              </div>
            </fieldset>

            <label className="block text-sm">
              Theme
              <select
                className={`${INPUT} mt-1 w-full`}
                value={effective.theme}
                onChange={(event) => patch({ theme: event.target.value as EngineConfig["theme"] })}
              >
                <option value="orbital">orbital</option>
                <option value="editorial">editorial</option>
              </select>
            </label>

            <label className="block text-sm">
              Scroll length (vh)
              <input
                className={`${INPUT} mt-1 w-full`}
                type="number"
                min="500"
                max="600"
                step="1"
                value={effective.scrollVh}
                onChange={(event) => patch({ scrollVh: event.target.value === "" ? 0 : Number(event.target.value) })}
              />
            </label>

            <fieldset>
              <legend className="text-sm">Act ranges</legend>
              <div className="mt-2 space-y-2">
                {effective.acts.map((act, index) => (
                  <div key={index} className="grid grid-cols-[3.5rem_1fr_1fr] items-end gap-2">
                    <span className="pb-2 font-mono text-xs text-sw-muted">Act {index + 1}</span>
                    <label className="block text-xs text-sw-muted">
                      Start
                      <input
                        className={`${INPUT} mt-1 w-full`}
                        type="number"
                        min="0"
                        max="1"
                        step="0.01"
                        value={act[0]}
                        onChange={(event) => setAct(index, 0, event.target.value === "" ? 0 : Number(event.target.value))}
                      />
                    </label>
                    <label className="block text-xs text-sw-muted">
                      End
                      <input
                        className={`${INPUT} mt-1 w-full`}
                        type="number"
                        min="0"
                        max="1"
                        step="0.01"
                        value={act[1]}
                        onChange={(event) => setAct(index, 1, event.target.value === "" ? 0 : Number(event.target.value))}
                      />
                    </label>
                  </div>
                ))}
              </div>
            </fieldset>

            <label className="block text-sm">
              Mobile scale
              <input
                className="mt-2 w-full"
                type="range"
                min="0.1"
                max="1"
                step="0.05"
                value={effective.mobileScale}
                onChange={(event) => patch({ mobileScale: Number(event.target.value) })}
              />
              <span className="font-mono text-xs text-sw-muted">{effective.mobileScale.toFixed(2)}</span>
            </label>

            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={effective.bloom} onChange={(event) => patch({ bloom: event.target.checked })} />
              Bloom pass
            </label>

            {errors.length > 0 && (
              <ul role="alert" className="space-y-1 rounded-md border border-sw-alert p-3 font-mono text-xs text-sw-alert">
                {errors.map((message) => (
                  <li key={message}>{message}</li>
                ))}
              </ul>
            )}

            {saveParts && (
              <div role="alert" data-testid="engine-save-error" className="rounded-md border border-sw-alert p-3 font-mono text-xs">
                <p className="text-sw-alert">{saveParts.message}</p>
                <p className="mt-1 text-sw-muted">
                  Code {saveParts.code}
                  {saveParts.requestId ? ` · Request ID ${saveParts.requestId}` : ""}
                </p>
                {saveParts.code === "VERSION_CONFLICT" && (
                  <button
                    type="button"
                    className={`${BTN} mt-2`}
                    onClick={() => {
                      setDraft(null);
                      save.reset();
                      void configQuery.refetch();
                    }}
                  >
                    Load saved config
                  </button>
                )}
              </div>
            )}
            {save.isSuccess && !dirty && (
              <p role="status" className="font-mono text-xs text-sw-accent">
                Saved engine config version {save.data?.data.version ?? record?.version}.
              </p>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={BTN_PRIMARY}
                disabled={!dirty || errors.length > 0 || save.isPending}
                onClick={() => save.mutate(effective)}
              >
                {save.isPending ? "Saving…" : "Save draft"}
              </button>
              <button type="button" className={BTN} disabled={!dirty || save.isPending} onClick={() => setDraft(null)}>
                Reset
              </button>
            </div>
          </div>

          <div className="space-y-4 lg:col-span-8">
            <section className={CARD} aria-labelledby="poster-heading">
              <h2 id="poster-heading" className="text-sm font-medium">
                Poster preview
              </h2>
              <Image
                src="/engine-poster.svg"
                alt="Static poster preview of the visual engine"
                className="mt-3 h-auto w-full rounded-md border border-sw-line"
                width={640}
                height={360}
                unoptimized
              />
              <p className="mt-2 text-xs text-sw-fg2">
                This preview is a static image. The app shell never mounts WebGL; the live engine runs only on the marketing landing.
              </p>
            </section>
            <section className={CARD} aria-labelledby="engine-json-heading">
              <h2 id="engine-json-heading" className="text-sm font-medium">
                Config JSON preview
              </h2>
              <pre className="mt-3 overflow-x-auto rounded-md border border-sw-line bg-sw-surface p-3 font-mono text-xs">
                {JSON.stringify(effective, null, 2)}
              </pre>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}

export function EngineConfiguratorView() {
  return (
    <Suspense
      fallback={
        <div aria-busy="true" aria-label="Loading engine configurator" className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-4"><RowsSkeleton rows={8} /></div>
          <div className="lg:col-span-8"><RowsSkeleton rows={6} /></div>
        </div>
      }
    >
      <Body />
    </Suspense>
  );
}
