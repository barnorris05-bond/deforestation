"use client";
import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { EmptyState } from "@/components/ui/EmptyState";
import { api } from "@/lib/apiClient";
import { keys } from "@/lib/queryKeys";
import { useRoleGate } from "@/hooks/useRoleGate";
import { useTabQuerySync } from "@/hooks/useTabQuerySync";
import {
  BTN, BTN_PRIMARY, CARD, INPUT, RowsSkeleton, StaleStamp, ViewError, errorParts,
} from "./viewState";

interface AssetDto {
  id: string;
  name: string;
  kind: string;
  mime: string;
  bytes: number;
  posterId: string | null;
  meta: { keyframes?: number[]; seams?: number[] } | null;
  createdAt: string;
}
const FPS = 24;

function markers(meta: AssetDto["meta"]): { keyframes: number[]; seams: number[] } {
  const rawKeyframes = meta && Array.isArray(meta.keyframes) ? meta.keyframes : [];
  const rawSeams = meta && Array.isArray(meta.seams) ? meta.seams : [];
  return {
    keyframes: rawKeyframes.filter((value) => typeof value === "number" && Number.isFinite(value) && value >= 0),
    seams: rawSeams.filter((value) => typeof value === "number" && Number.isFinite(value) && value >= 0),
  };
}

function Body() {
  const { get, setParams } = useTabQuerySync();
  const { can } = useRoleGate();
  const canWrite = can("asset:write");
  const client = useQueryClient();
  const item = get("item");
  const [fit, setFit] = useState<"contain" | "cover">("contain");
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [decodeError, setDecodeError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [aTime, setATime] = useState<number | null>(null);
  const [bTime, setBTime] = useState<number | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const videosQuery = useQuery({
    queryKey: ["media", "videos"],
    queryFn: ({ signal }) => api<AssetDto[]>("assets?kind=video&limit=100", { signal }),
  });
  const videos = useMemo(() => videosQuery.data?.data ?? [], [videosQuery.data]);
  const selected = videos.find((video) => video.id === item) ?? videos[0] ?? null;
  const marks = useMemo(() => markers(selected?.meta ?? null), [selected]);

  useEffect(() => {
    setDuration(0);
    setCurrentTime(0);
    setPlaying(false);
    setDecodeError(false);
    setATime(null);
    setBTime(null);
  }, [selected?.id]);

  const saveMarkers = useMutation({
    mutationFn: ({ id, keyframes, seams }: { id: string; keyframes: number[]; seams: number[] }) =>
      api<null>(`assets/${id}`, { method: "PATCH", json: { meta: { keyframes, seams } } }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ["media"] }),
  });

  if (videosQuery.isPending) {
    return (
      <div aria-busy="true" aria-label="Loading scrub inspector" className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-9"><RowsSkeleton rows={10} /></div>
        <div className="lg:col-span-3"><RowsSkeleton rows={6} /></div>
      </div>
    );
  }
  if (videosQuery.isError) return <ViewError error={videosQuery.error} onRetry={() => void videosQuery.refetch()} />;
  if (!selected) {
    return (
      <EmptyState
        title="Select a video or sequence."
        description="Upload an MP4 asset in the asset library to inspect frames, keyframes and seams."
        action={
          <Link href="/app/media/library" className={BTN_PRIMARY}>
            Open asset library
          </Link>
        }
      />
    );
  }

  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const seek = (time: number) => {
    const next = Math.max(0, Math.min(safeDuration || time, time));
    if (videoRef.current) videoRef.current.currentTime = next;
    setCurrentTime(next);
  };
  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) void video.play().catch(() => setDecodeError(true));
    else video.pause();
  };
  const recordKeyframe = () => {
    const next = [...marks.keyframes, Math.round(currentTime * 1000) / 1000].slice(0, 2000);
    saveMarkers.mutate({ id: selected.id, keyframes: next, seams: marks.seams });
  };
  const recordSeam = () => {
    const next = [...marks.seams, Math.round(currentTime * 1000) / 1000].slice(0, 100);
    saveMarkers.mutate({ id: selected.id, keyframes: marks.keyframes, seams: next });
  };
  const markParts = saveMarkers.error ? errorParts(saveMarkers.error) : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs uppercase tracking-wide text-sw-muted" htmlFor="scrub-asset">
            Video
          </label>
          <select
            id="scrub-asset"
            className={`${INPUT} max-w-sm`}
            value={selected.id}
            onChange={(event) => setParams({ item: event.target.value })}
          >
            {videos.map((video) => (
              <option key={video.id} value={video.id}>
                {video.name}
              </option>
            ))}
          </select>
          <div role="group" aria-label="Fit mode" className="flex overflow-hidden rounded-md border border-sw-line">
            {(["contain", "cover"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={fit === mode}
                onClick={() => setFit(mode)}
                className={`px-3 py-1.5 text-sm capitalize ${fit === mode ? "bg-sw-surface text-sw-fg" : "text-sw-muted hover:text-sw-fg"}`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>
        <StaleStamp updatedAt={videosQuery.dataUpdatedAt} intervalMs={30_000} />
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <section className={`${CARD} space-y-3 lg:col-span-9`} aria-labelledby="scrub-stage-heading">
          <h2 id="scrub-stage-heading" className="text-sm font-medium">
            Scrub stage
          </h2>
          {decodeError ? (
            <div role="alert" className="rounded-md border border-sw-alert p-4">
              <p className="text-sm">The browser could not decode this video.</p>
              <p className="mt-1 font-mono text-xs text-sw-muted">Code MEDIA_DECODE_FAILED · Asset {selected.id}</p>
              <button
                type="button"
                className={`${BTN} mt-3`}
                onClick={() => {
                  setDecodeError(false);
                  setReloadKey((value) => value + 1);
                }}
              >
                Retry decode
              </button>
            </div>
          ) : (
            <div className="overflow-hidden rounded-md border border-sw-line bg-[#11181c]">
              <video
                key={`${selected.id}-${reloadKey}`}
                ref={videoRef}
                src={`/api/assets/${selected.id}/file`}
                poster={selected.posterId ? `/api/assets/${selected.posterId}/file` : undefined}
                muted
                playsInline
                preload="metadata"
                className={`max-h-[28rem] w-full ${fit === "cover" ? "object-cover" : "object-contain"}`}
                onLoadedMetadata={(event) => {
                  const nextDuration = event.currentTarget.duration;
                  if (Number.isFinite(nextDuration)) setDuration(nextDuration);
                }}
                onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onEnded={() => setPlaying(false)}
                onError={() => setDecodeError(true)}
              />
            </div>
          )}

          <div className="space-y-2">
            <label className="block text-xs text-sw-muted" htmlFor="scrub-range">
              Scrubber: {currentTime.toFixed(2)}s of {safeDuration ? safeDuration.toFixed(2) : "?"}s
            </label>
            <input
              id="scrub-range"
              type="range"
              className="w-full"
              min={0}
              max={safeDuration || 1}
              step={0.01}
              value={Math.min(currentTime, safeDuration || 1)}
              disabled={!safeDuration}
              onChange={(event) => seek(Number(event.target.value))}
            />
            <div className="flex flex-wrap gap-2">
              <button type="button" className={BTN} onClick={togglePlay} disabled={decodeError}>
                {playing ? "Pause" : "Play"}
              </button>
              <button type="button" className={BTN} onClick={() => seek(currentTime - 1 / FPS)} disabled={!safeDuration}>
                Step −1 frame
              </button>
              <button type="button" className={BTN} onClick={() => seek(currentTime + 1 / FPS)} disabled={!safeDuration}>
                Step +1 frame
              </button>
              <button type="button" className={BTN} onClick={() => seek(0)} disabled={!safeDuration}>
                Start
              </button>
            </div>
          </div>
        </section>

        <div className="space-y-4 lg:col-span-3">
          <section className={CARD} aria-labelledby="seam-compare-heading">
            <h2 id="seam-compare-heading" className="text-sm font-medium">
              A/B seam compare
            </h2>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" className={BTN} onClick={() => setATime(currentTime)} disabled={!safeDuration}>
                Mark A
              </button>
              <button type="button" className={BTN} onClick={() => setBTime(currentTime)} disabled={!safeDuration}>
                Mark B
              </button>
            </div>
            <dl className="mt-3 grid grid-cols-[5rem_1fr] gap-2 text-sm">
              <dt className="text-sw-muted">A</dt>
              <dd className="font-mono text-xs">{aTime === null ? "—" : `${aTime.toFixed(2)}s`}</dd>
              <dt className="text-sw-muted">B</dt>
              <dd className="font-mono text-xs">{bTime === null ? "—" : `${bTime.toFixed(2)}s`}</dd>
              <dt className="text-sw-muted">Delta</dt>
              <dd className="font-mono text-xs">{aTime !== null && bTime !== null ? `${Math.abs(bTime - aTime).toFixed(2)}s` : "—"}</dd>
            </dl>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" className={BTN} disabled={aTime === null} onClick={() => aTime !== null && seek(aTime)}>
                Jump A
              </button>
              <button type="button" className={BTN} disabled={bTime === null} onClick={() => bTime !== null && seek(bTime)}>
                Jump B
              </button>
            </div>
          </section>

          <section className={CARD} aria-labelledby="keyframes-heading">
            <h2 id="keyframes-heading" className="text-sm font-medium">
              Keyframe strip
            </h2>
            {marks.keyframes.length === 0 ? (
              <p className="mt-2 text-sm text-sw-fg2">No keyframes recorded.</p>
            ) : (
              <>
                <div className="relative mt-4 h-3 rounded-full bg-sw-surface" aria-hidden>
                  {marks.keyframes.map((time, index) => (
                    <span
                      key={`${time}-${index}`}
                      className="absolute top-0 h-3 w-0.5 bg-sw-accent"
                      style={{ left: `${safeDuration ? Math.min(100, (time / safeDuration) * 100) : 0}%` }}
                    />
                  ))}
                  {marks.seams.map((time, index) => (
                    <span
                      key={`seam-${time}-${index}`}
                      className="absolute top-0 h-3 w-0.5 bg-sw-amber"
                      style={{ left: `${safeDuration ? Math.min(100, (time / safeDuration) * 100) : 0}%` }}
                    />
                  ))}
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {marks.keyframes.map((time, index) => (
                    <button
                      key={`${time}-${index}`}
                      type="button"
                      className="rounded-md border border-sw-line px-1.5 py-0.5 font-mono text-[11px] hover:border-sw-active"
                      onClick={() => seek(time)}
                    >
                      {time.toFixed(2)}s
                    </button>
                  ))}
                </div>
              </>
            )}
            {marks.seams.length > 0 && (
              <>
                <h3 className="mt-4 text-xs uppercase tracking-wide text-sw-muted">Seams</h3>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {marks.seams.map((time, index) => (
                    <button
                      key={`${time}-${index}`}
                      type="button"
                      className="rounded-md border border-sw-amber px-1.5 py-0.5 font-mono text-[11px] text-sw-amber"
                      onClick={() => seek(time)}
                    >
                      {time.toFixed(2)}s
                    </button>
                  ))}
                </div>
              </>
            )}
            {canWrite ? (
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className={BTN} disabled={!safeDuration || saveMarkers.isPending} onClick={recordKeyframe}>
                  Record keyframe
                </button>
                <button type="button" className={BTN} disabled={!safeDuration || saveMarkers.isPending} onClick={recordSeam}>
                  Record seam
                </button>
              </div>
            ) : (
              <p className="mt-3 font-mono text-xs text-sw-muted">Read-only · recording markers requires asset:write</p>
            )}
            {markParts && (
              <div role="alert" className="mt-3 rounded-md border border-sw-alert p-3 font-mono text-xs">
                <p className="text-sw-alert">{markParts.message}</p>
                <p className="mt-1 text-sw-muted">
                  Code {markParts.code}
                  {markParts.requestId ? ` · Request ID ${markParts.requestId}` : ""}
                </p>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

export function ScrubInspectorView() {
  return (
    <Suspense
      fallback={
        <div aria-busy="true" aria-label="Loading scrub inspector" className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-9"><RowsSkeleton rows={10} /></div>
          <div className="lg:col-span-3"><RowsSkeleton rows={6} /></div>
        </div>
      }
    >
      <Body />
    </Suspense>
  );
}
