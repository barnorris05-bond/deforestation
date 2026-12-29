"use client";
import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Trash2, Upload } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { SlideOverDrawer } from "@/components/ui/SlideOverDrawer";
import { api, ClientError } from "@/lib/apiClient";
import { keys } from "@/lib/queryKeys";
import { useRoleGate } from "@/hooks/useRoleGate";
import { useTabQuerySync } from "@/hooks/useTabQuerySync";
import {
  BTN, BTN_DANGER, BTN_PRIMARY, CARD, FilteredEmpty, INPUT, RowsSkeleton, StaleStamp, ViewError, errorParts,
} from "./viewState";

interface AssetDto {
  id: string;
  name: string;
  kind: "image" | "video" | string;
  mime: string;
  bytes: number;
  posterId: string | null;
  meta: { keyframes?: number[]; seams?: number[] } | null;
  createdAt: string;
}
const KINDS = [
  { id: "all", label: "All" },
  { id: "image", label: "Images" },
  { id: "video", label: "Videos" },
] as const;

async function uploadAsset(file: File): Promise<void> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch("/api/assets", { method: "POST", headers: { "x-bp-csrf": "1" }, body: form });
  const body = (await res.json().catch(() => null)) as
    | { ok: true }
    | { ok: false; error?: { code?: string; message?: string; requestId?: string } }
    | null;
  if (!res.ok || !body || !("ok" in body) || body.ok !== true) {
    const failure = body && "error" in body ? body.error : undefined;
    throw new ClientError(res.status, failure?.code ?? "UPLOAD_REJECTED", failure?.message ?? "Upload failed", failure?.requestId);
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} kB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function Body() {
  const { get, setParams } = useTabQuerySync();
  const { can } = useRoleGate();
  const canWrite = can("asset:write");
  const client = useQueryClient();
  const kindParam = get("kind");
  const kind = kindParam === "image" || kindParam === "video" ? kindParam : "";
  const item = get("item");
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadErrors, setUploadErrors] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const [name, setName] = useState("");
  const [posterChoice, setPosterChoice] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const query = useInfiniteQuery({
    queryKey: keys.assets(kind || "all"),
    initialPageParam: "",
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({ limit: "24" });
      if (pageParam) params.set("cursor", pageParam);
      if (kind) params.set("kind", kind);
      return api<AssetDto[]>(`assets?${params}`, { signal });
    },
    getNextPageParam: (last) => last.meta?.nextCursor ?? undefined,
  });
  const assets = useMemo(() => query.data?.pages.flatMap((page) => page.data) ?? [], [query.data]);
  const selected = assets.find((asset) => asset.id === item) ?? null;

  const postersQuery = useQuery({
    queryKey: ["media", "poster-options"],
    queryFn: ({ signal }) => api<AssetDto[]>("assets?kind=image&limit=100", { signal }),
    enabled: selected !== null,
  });
  const posterOptions = postersQuery.data?.data ?? [];

  useEffect(() => {
    rename.reset();
    setPoster.reset();
    remove.reset();
    setConfirmDelete(false);
    setCopied(false);
    if (selected) {
      setName(selected.name);
      setPosterChoice(selected.posterId ?? "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item]);

  const invalidate = () => void client.invalidateQueries({ queryKey: ["media"] });
  const rename = useMutation({
    mutationFn: ({ id, value }: { id: string; value: string }) => api<null>(`assets/${id}`, { method: "PATCH", json: { name: value } }),
    onSuccess: invalidate,
  });
  const setPoster = useMutation({
    mutationFn: ({ id, posterId }: { id: string; posterId: string | null }) =>
      api<null>(`assets/${id}`, { method: "PATCH", json: { posterId } }),
    onSuccess: invalidate,
  });
  const remove = useMutation({
    mutationFn: (id: string) => api<null>(`assets/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      invalidate();
      setParams({ item: null });
    },
  });

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    if (!canWrite) {
      setUploadErrors(["Upload requires the asset:write permission."]);
      return;
    }
    setUploadErrors([]);
    setUploading(true);
    const failures: string[] = [];
    for (const file of Array.from(files)) {
      try {
        await uploadAsset(file);
      } catch (error) {
        const parts = errorParts(error);
        failures.push(`${file.name}: ${parts.message} · Code ${parts.code}${parts.requestId ? ` · Request ID ${parts.requestId}` : ""}`);
      }
    }
    setUploading(false);
    setUploadErrors(failures);
    invalidate();
    if (fileRef.current) fileRef.current.value = "";
  };

  const copyUrl = async (asset: AssetDto) => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/api/assets/${asset.id}/file`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  const actionParts = rename.error
    ? errorParts(rename.error)
    : setPoster.error
      ? errorParts(setPoster.error)
      : remove.error
        ? errorParts(remove.error)
        : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Asset kind filter" className="flex overflow-hidden rounded-md border border-sw-line">
            {KINDS.map((option) => (
              <button
                key={option.id}
                type="button"
                aria-pressed={(kind || "all") === option.id}
                onClick={() => setParams({ kind: option.id === "all" ? null : option.id })}
                className={`px-3 py-1.5 text-sm ${(kind || "all") === option.id ? "bg-sw-surface text-sw-fg" : "text-sw-muted hover:text-sw-fg"}`}
              >
                {option.label}
              </button>
            ))}
          </div>
          {canWrite ? (
            <>
              <input
                ref={fileRef}
                id="asset-upload"
                type="file"
                accept="image/webp,image/png,image/jpeg,video/mp4"
                multiple
                className="sr-only"
                onChange={(event) => void handleFiles(event.target.files)}
              />
              <label
                htmlFor="asset-upload"
                className={`${BTN_PRIMARY} cursor-pointer ${uploading ? "opacity-40" : ""}`}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  void handleFiles(event.dataTransfer.files);
                }}
              >
                <Upload className="h-3.5 w-3.5" aria-hidden /> {uploading ? "Uploading…" : "Upload files"}
              </label>
              <span className="text-xs text-sw-muted">Drop WebP, PNG, JPEG or MP4 files (50 MB max) on the button.</span>
            </>
          ) : (
            <span className="font-mono text-xs text-sw-muted">Read-only · requires asset:write</span>
          )}
        </div>
        <StaleStamp updatedAt={query.dataUpdatedAt} intervalMs={30_000} />
      </div>

      {uploadErrors.length > 0 && (
        <ul role="alert" data-testid="upload-errors" className="space-y-1 rounded-md border border-sw-alert p-3 font-mono text-xs text-sw-alert">
          {uploadErrors.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      )}

      {query.isPending ? (
        <div aria-busy="true" aria-label="Loading assets" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 12 }, (_, index) => (
            <div key={index} className="h-44 animate-pulse rounded-lg border border-sw-line bg-sw-surface" />
          ))}
        </div>
      ) : query.isError ? (
        <ViewError error={query.error} onRetry={() => void query.refetch()} />
      ) : assets.length === 0 && !kind ? (
        <EmptyState
          title="No assets uploaded."
          description="Upload a poster image or an MP4 sequence to start the media library."
          action={
            canWrite ? (
              <button type="button" className={BTN_PRIMARY} onClick={() => fileRef.current?.click()}>
                Upload
              </button>
            ) : undefined
          }
        />
      ) : assets.length === 0 ? (
        <FilteredEmpty label="No assets of this kind." onClear={() => setParams({ kind: null })} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {assets.map((asset) => (
            <article key={asset.id} className={`${CARD} flex flex-col gap-2 p-3`}>
              <button
                type="button"
                onClick={() => setParams({ item: asset.id }, "push")}
                className="block aspect-video w-full overflow-hidden rounded-md border border-sw-line bg-sw-surface text-left"
                aria-label={`Open ${asset.name}`}
              >
                {asset.kind === "image" || asset.posterId ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`/api/assets/${asset.kind === "image" ? asset.id : asset.posterId}/file`}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="flex h-full items-center justify-center font-mono text-xs text-sw-muted">MP4</span>
                )}
              </button>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{asset.name}</p>
                <p className="font-mono text-xs text-sw-muted">
                  {asset.kind} · {formatBytes(asset.bytes)}
                </p>
              </div>
              <div className="mt-auto flex flex-wrap gap-2">
                <button type="button" className={BTN} onClick={() => void copyUrl(asset)}>
                  <Copy className="h-3.5 w-3.5" aria-hidden /> Copy URL
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {query.hasNextPage && (
        <button type="button" className={BTN} onClick={() => void query.fetchNextPage()} disabled={query.isFetchingNextPage}>
          {query.isFetchingNextPage ? "Loading more…" : "Load more assets"}
        </button>
      )}

      <SlideOverDrawer open={selected !== null} title={selected?.name ?? ""} onClose={() => setParams({ item: null })}>
        {selected && (
          <div className="space-y-4">
            <div className="overflow-hidden rounded-md border border-sw-line bg-sw-surface">
              {selected.kind === "image" ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/assets/${selected.id}/file`} alt={selected.name} className="max-h-64 w-full object-contain" />
              ) : (
                <video
                  key={selected.id}
                  src={`/api/assets/${selected.id}/file`}
                  poster={selected.posterId ? `/api/assets/${selected.posterId}/file` : undefined}
                  controls
                  muted
                  preload="metadata"
                  className="max-h-64 w-full"
                />
              )}
            </div>
            <dl className="grid grid-cols-[7rem_1fr] gap-2 text-sm">
              <dt className="text-sw-muted">Kind</dt>
              <dd className="font-mono text-xs">{selected.kind}</dd>
              <dt className="text-sw-muted">MIME</dt>
              <dd className="font-mono text-xs">{selected.mime}</dd>
              <dt className="text-sw-muted">Size</dt>
              <dd className="font-mono text-xs">{formatBytes(selected.bytes)}</dd>
              <dt className="text-sw-muted">Asset ID</dt>
              <dd className="break-all font-mono text-xs">{selected.id}</dd>
              <dt className="text-sw-muted">File URL</dt>
              <dd className="break-all font-mono text-xs">/api/assets/{selected.id}/file</dd>
            </dl>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={BTN} onClick={() => void copyUrl(selected)}>
                <Copy className="h-3.5 w-3.5" aria-hidden /> {copied ? "Copied" : "Copy URL"}
              </button>
            </div>

            {canWrite ? (
              <div className="space-y-4 border-t border-sw-line pt-4">
                <form
                  className="flex flex-wrap items-end gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (name.trim()) rename.mutate({ id: selected.id, value: name.trim() });
                  }}
                >
                  <label className="text-sm">
                    Name
                    <input className={`${INPUT} mt-1 block`} value={name} onChange={(event) => setName(event.target.value)} maxLength={200} required />
                  </label>
                  <button type="submit" className={BTN} disabled={rename.isPending || name.trim() === selected.name}>
                    {rename.isPending ? "Saving…" : "Rename"}
                  </button>
                </form>

                <div className="space-y-2">
                  <label className="block text-sm" htmlFor="poster-picker">
                    Poster image
                    <select
                      id="poster-picker"
                      className={`${INPUT} mt-1 w-full`}
                      value={posterChoice}
                      onChange={(event) => setPosterChoice(event.target.value)}
                    >
                      <option value="">No poster</option>
                      {posterOptions.map((poster) => (
                        <option key={poster.id} value={poster.id}>
                          {poster.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    className={BTN}
                    disabled={setPoster.isPending}
                    onClick={() => setPoster.mutate({ id: selected.id, posterId: posterChoice ? posterChoice : null })}
                  >
                    {setPoster.isPending ? "Saving…" : "Save poster"}
                  </button>
                </div>

                {actionParts && (
                  <div role="alert" className="rounded-md border border-sw-alert p-3 font-mono text-xs">
                    <p className="text-sw-alert">{actionParts.message}</p>
                    <p className="mt-1 text-sw-muted">
                      Code {actionParts.code}
                      {actionParts.requestId ? ` · Request ID ${actionParts.requestId}` : ""}
                    </p>
                  </div>
                )}

                <div className="border-t border-sw-line pt-3">
                  {confirmDelete ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm">Delete this asset?</span>
                      <button type="button" className={BTN_DANGER} disabled={remove.isPending} onClick={() => remove.mutate(selected.id)}>
                        {remove.isPending ? "Deleting…" : "Confirm delete"}
                      </button>
                      <button type="button" className={BTN} onClick={() => setConfirmDelete(false)}>
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button type="button" className={BTN_DANGER} onClick={() => setConfirmDelete(true)}>
                      <Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete asset
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <p className="font-mono text-xs text-sw-muted">Read-only · rename, poster and delete require asset:write</p>
            )}
          </div>
        )}
      </SlideOverDrawer>
    </div>
  );
}

export function LibraryView() {
  return (
    <Suspense
      fallback={
        <div aria-busy="true" aria-label="Loading assets" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 12 }, (_, index) => (
            <div key={index} className="h-44 animate-pulse rounded-lg border border-sw-line bg-sw-surface" />
          ))}
        </div>
      }
    >
      <Body />
    </Suspense>
  );
}
