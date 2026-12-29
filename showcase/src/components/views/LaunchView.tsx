"use client";
import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Play, Pin, PinOff } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { SlideOverDrawer } from "@/components/ui/SlideOverDrawer";
import { SKILLS } from "@/config/skillCatalog";
import { api } from "@/lib/apiClient";
import { keys } from "@/lib/queryKeys";
import { useRoleGate } from "@/hooks/useRoleGate";
import { useTabQuerySync } from "@/hooks/useTabQuerySync";
import {
  BTN, BTN_PRIMARY, CARD, CardsSkeleton, INPUT, RowsSkeleton, StaleStamp, ViewError, errorParts,
} from "./viewState";

interface RunDto {
  id: string;
  skillSlug: string;
  status: string;
  costUsd: string | number;
  createdAt: string;
}

interface LaunchData { pins: string[]; recent: RunDto[] }

function Body() {
  const { get, setParams } = useTabQuerySync();
  const { can } = useRoleGate();
  const canRun = can("run:execute");
  const client = useQueryClient();
  const confirmSkillSlug = get("item");
  const [pinChoice, setPinChoice] = useState("");
  const [maxCost, setMaxCost] = useState("5");

  const query = useQuery({
    queryKey: keys.launch,
    queryFn: ({ signal }) => api<LaunchData>("launch", { signal }),
  });
  const data = query.data?.data;
  const pins = useMemo(() => data?.pins ?? [], [data]);
  const recent = useMemo(() => data?.recent ?? [], [data]);

  const pinnedTiles = useMemo(
    () =>
      pins
        .map((slug) => SKILLS.find((skill) => skill.slug === slug))
        .filter((skill): skill is (typeof SKILLS)[number] => skill !== undefined),
    [pins],
  );
  const unpinned = useMemo(() => SKILLS.filter((skill) => !pins.includes(skill.slug)), [pins]);
  const confirmSkill = SKILLS.find((skill) => skill.slug === confirmSkillSlug) ?? null;

  const invalidate = () => {
    void client.invalidateQueries({ queryKey: keys.launch });
    void client.invalidateQueries({ queryKey: keys.allProjects });
    void client.invalidateQueries({ queryKey: ["overview"] });
    void client.invalidateQueries({ queryKey: ["agents"] });
  };

  const setPins = useMutation({
    mutationFn: (next: string[]) => api<null>("launch", { method: "PATCH", json: { pins: next } }),
    onSuccess: invalidate,
  });
  const launch = useMutation({
    mutationFn: ({ skillSlug, cap }: { skillSlug: string; cap: number }) =>
      api<RunDto>("runs", { method: "POST", json: { skillSlug, input: {}, maxCostUsd: cap } }),
    onSuccess: invalidate,
  });

  const openConfirm = (slug: string) => {
    launch.reset();
    setMaxCost("5");
    setParams({ item: slug }, "push");
  };
  const closeConfirm = () => {
    launch.reset();
    setParams({ item: null });
  };
  const confirmLaunch = () => {
    if (!confirmSkill) return;
    const cap = Number(maxCost);
    if (!Number.isFinite(cap) || cap <= 0 || cap > 1000) return;
    launch.mutate({ skillSlug: confirmSkill.slug, cap });
  };

  const launchParts = launch.error ? errorParts(launch.error) : null;
  const pinParts = setPins.error ? errorParts(setPins.error) : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <label className="text-xs uppercase tracking-wide text-sw-muted" htmlFor="pin-choice">
            Pin a skill
          </label>
          <select id="pin-choice" className={`${INPUT} max-w-xs`} value={pinChoice} onChange={(event) => setPinChoice(event.target.value)} disabled={!canRun || unpinned.length === 0}>
            <option value="">Select a skill…</option>
            {unpinned.map((skill) => (
              <option key={skill.id} value={skill.slug}>
                {skill.slug}
              </option>
            ))}
          </select>
          <button
            type="button"
            className={BTN}
            disabled={!canRun || !pinChoice || setPins.isPending}
            onClick={() => {
              setPins.mutate([...pins, pinChoice]);
              setPinChoice("");
            }}
          >
            <Pin className="h-3.5 w-3.5" aria-hidden /> Pin
          </button>
        </div>
        <StaleStamp updatedAt={query.dataUpdatedAt} intervalMs={30_000} />
      </div>
      {pinParts && (
        <p role="alert" className="font-mono text-xs text-sw-alert">
          {pinParts.message} · Code {pinParts.code}
          {pinParts.requestId ? ` · Request ID ${pinParts.requestId}` : ""}
        </p>
      )}

      {query.isPending ? (
        <div aria-busy="true" aria-label="Loading launch actions" className="space-y-4">
          <CardsSkeleton count={6} />
          <RowsSkeleton rows={4} />
        </div>
      ) : query.isError ? (
        <ViewError error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <>
          {pinnedTiles.length === 0 ? (
            <EmptyState
              title="No pinned actions"
              description="Pin a skill from the catalog to launch it from here."
              action={
                unpinned.length > 0 ? (
                  <button
                    type="button"
                    className={BTN_PRIMARY}
                    disabled={!canRun || setPins.isPending}
                    onClick={() => setPins.mutate([...pins, unpinned[0]!.slug])}
                  >
                    Pin from catalog
                  </button>
                ) : undefined
              }
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {pinnedTiles.map((skill) => (
                <article key={skill.id} className={`${CARD} flex flex-col gap-3`}>
                  <div className="min-w-0">
                    <p className="font-mono text-xs text-sw-muted">{skill.id} · {skill.category}</p>
                    <h2 className="mt-1 break-words font-medium">{skill.slug}</h2>
                  </div>
                  <p className="font-mono text-xs text-sw-muted">Cost cap $5.00 default</p>
                  <div className="mt-auto flex flex-wrap gap-2">
                    <button type="button" className={BTN_PRIMARY} onClick={() => openConfirm(skill.slug)} disabled={!canRun}>
                      <Play className="h-3.5 w-3.5" aria-hidden /> Launch
                    </button>
                    <button
                      type="button"
                      className={BTN}
                      aria-label={`Unpin ${skill.slug}`}
                      onClick={() => setPins.mutate(pins.filter((slug) => slug !== skill.slug))}
                      disabled={!canRun || setPins.isPending}
                    >
                      <PinOff className="h-3.5 w-3.5" aria-hidden /> Unpin
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}

          <section className={CARD} aria-labelledby="recent-launches-heading">
            <h2 id="recent-launches-heading" className="text-sm font-medium">
              Recent launches
            </h2>
            {recent.length === 0 ? (
              <p className="mt-2 text-sm text-sw-fg2">No launches yet. Launch a pinned skill to see it here.</p>
            ) : (
              <ul className="mt-3 divide-y divide-sw-line text-sm">
                {recent.map((run) => (
                  <li key={run.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span className="flex min-w-0 flex-wrap items-center gap-2">
                      <Link className="font-mono text-xs text-sw-accent hover:underline" href={`/app/agents/runs?item=${encodeURIComponent(run.id)}`}>
                        {run.skillSlug}
                      </Link>
                      <span className="font-mono text-xs text-sw-muted">{run.status}</span>
                      <span className="font-mono text-xs text-sw-muted">${Number(run.costUsd).toFixed(4)}</span>
                    </span>
                    <time className="font-mono text-xs text-sw-muted" dateTime={run.createdAt}>
                      {new Date(run.createdAt).toLocaleString()}
                    </time>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      <SlideOverDrawer open={confirmSkill !== null} title="Confirm launch" onClose={closeConfirm}>
        {confirmSkill && (
          <div className="space-y-4">
            <p className="text-sm">
              Launch <span className="font-mono text-sw-accent">{confirmSkill.slug}</span> with an empty input payload.
            </p>
            <label className="block text-sm">
              Maximum cost (USD)
              <input
                className={`${INPUT} mt-1 w-full`}
                type="number"
                min="0.01"
                max="1000"
                step="0.5"
                value={maxCost}
                onChange={(event) => setMaxCost(event.target.value)}
              />
            </label>
            <p className="text-xs text-sw-fg2">The run is queued with this cost cap. A tripped circuit breaker blocks new runs.</p>
            {launchParts && (
              <div role="alert" data-testid="launch-error" className="rounded-md border border-sw-alert p-3 font-mono text-xs">
                <p className="text-sw-alert">{launchParts.message}</p>
                <p className="mt-1 text-sw-muted">
                  Code {launchParts.code}
                  {launchParts.requestId ? ` · Request ID ${launchParts.requestId}` : ""}
                </p>
              </div>
            )}
            {launch.isSuccess && launch.data?.data && (
              <p role="status" className="rounded-md border border-sw-active p-3 text-sm">
                Queued run{" "}
                <Link className="font-mono text-xs text-sw-accent underline" href={`/app/agents/runs?item=${encodeURIComponent(launch.data.data.id)}`}>
                  {launch.data.data.id}
                </Link>
                .
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <button type="button" className={BTN_PRIMARY} onClick={confirmLaunch} disabled={launch.isPending || !canRun}>
                {launch.isPending ? "Queuing…" : "Confirm launch"}
              </button>
              <button type="button" className={BTN} onClick={closeConfirm}>
                Cancel
              </button>
            </div>
          </div>
        )}
      </SlideOverDrawer>
    </div>
  );
}

export function LaunchView() {
  return (
    <Suspense
      fallback={
        <div aria-busy="true" aria-label="Loading launch actions" className="space-y-4">
          <CardsSkeleton count={6} />
          <RowsSkeleton rows={4} />
        </div>
      }
    >
      <Body />
    </Suspense>
  );
}
