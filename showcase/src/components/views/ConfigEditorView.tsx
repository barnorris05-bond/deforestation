"use client";
import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { EmptyState } from "@/components/ui/EmptyState";
import { SlideOverDrawer } from "@/components/ui/SlideOverDrawer";
import { api, ClientError } from "@/lib/apiClient";
import { keys } from "@/lib/queryKeys";
import { diffStats, lineDiff } from "@/lib/lineDiff";
import { useRoleGate } from "@/hooks/useRoleGate";
import { useTabQuerySync } from "@/hooks/useTabQuerySync";
import {
  BTN, BTN_PRIMARY, CARD, ForbiddenState, RowsSkeleton, StaleStamp, ViewError, errorParts,
} from "./viewState";

type Section = Record<string, unknown>;
interface ConfigBody { stack: Section; icp: Section; offer: Section; state: Section }
interface ConfigRecord { id: string; version: number; authorId: string; createdAt: string; config: ConfigBody }

const SECTIONS = ["stack", "icp", "offer", "state"] as const;
const SECRET_KEY = /(secret|token|password|api[_-]?key)$/i;
const TEMPLATE: ConfigBody = { stack: {}, icp: {}, offer: {}, state: {} };

type Validation = { ok: true; config: ConfigBody } | { ok: false; errors: string[] };

function findRawSecrets(value: unknown, key = "", path = "$"): string[] {
  if (typeof value === "string") return SECRET_KEY.test(key) && !value.startsWith("secretRef:") ? [path] : [];
  if (Array.isArray(value)) return value.flatMap((entry, index) => findRawSecrets(entry, key, `${path}[${index}]`));
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([childKey, child]) =>
      findRawSecrets(child, childKey, path === "$" ? childKey : `${path}.${childKey}`),
    );
  }
  return [];
}

function validate(text: string): Validation {
  if (!text.trim()) return { ok: false, errors: ["Editor is empty."] };
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    return { ok: false, errors: [`Invalid JSON: ${error instanceof Error ? error.message : "parse error"}`] };
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return { ok: false, errors: ["Config must be a JSON object with stack, icp, offer and state."] };
  }
  const object = parsed as Record<string, unknown>;
  const errors: string[] = [];
  for (const key of SECTIONS) {
    const section = object[key];
    if (typeof section !== "object" || section === null || Array.isArray(section)) errors.push(`"${key}" must be an object.`);
  }
  for (const path of findRawSecrets(object)) errors.push(`Raw secret at ${path}; use secretRef:<provider> instead.`);
  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    config: {
      stack: object.stack as Section,
      icp: object.icp as Section,
      offer: object.offer as Section,
      state: object.state as Section,
    },
  };
}

function conflictServer(error: unknown): ConfigRecord | null {
  if (!(error instanceof ClientError) || error.code !== "CONFIG_CONFLICT") return null;
  const details = error.details;
  if (!details || typeof details !== "object") return null;
  const record = details as Partial<ConfigRecord>;
  if (typeof record.version !== "number" || !record.config || typeof record.config !== "object") return null;
  return {
    id: record.id ?? "server",
    version: record.version,
    authorId: record.authorId ?? "",
    createdAt: record.createdAt ?? "",
    config: record.config as ConfigBody,
  };
}

function Body() {
  const { get, setParams } = useTabQuerySync();
  const { can } = useRoleGate();
  const canWrite = can("config:write");
  const client = useQueryClient();
  const [draft, setDraft] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [savedVersion, setSavedVersion] = useState<number | null>(null);
  const [validationTick, setValidationTick] = useState(0);
  const [validatedAt, setValidatedAt] = useState<number | null>(null);
  const historyParam = get("view") === "history";

  const query = useQuery({
    queryKey: keys.pipelineConfig,
    queryFn: ({ signal }) => api<ConfigRecord[]>("pipeline-config", { signal }),
    enabled: canWrite,
  });
  const history = query.data?.data ?? [];
  const latest = history[0] ?? null;
  const serverText = latest ? JSON.stringify(latest.config, null, 2) : "";
  const text = draft ?? serverText;
  const dirty = draft !== null && draft !== serverText;
  const validation = useMemo(() => {
    void validationTick;
    return validate(text);
  }, [text, validationTick]);

  const save = useMutation({
    mutationFn: (config: ConfigBody) =>
      api<ConfigRecord>("pipeline-config", { method: "PATCH", json: { version: latest?.version ?? 0, config } }),
    onSuccess: (result) => {
      setDraft(null);
      setSavedVersion(result.data.version);
      void client.invalidateQueries({ queryKey: keys.pipelineConfig });
    },
  });

  useEffect(() => {
    setHistoryOpen(historyParam);
  }, [historyParam]);

  const closeHistory = () => {
    setHistoryOpen(false);
    if (historyParam) setParams({ view: null });
  };

  if (!canWrite) return <ForbiddenState permission="config:write" />;

  const submit = () => {
    setSavedVersion(null);
    if (!validation.ok) return;
    save.mutate(validation.config);
  };

  const parts = save.error ? errorParts(save.error) : null;
  const conflict = conflictServer(save.error);
  const conflictText = conflict ? JSON.stringify(conflict.config, null, 2) : null;
  const conflictDiff = conflictText !== null ? lineDiff(conflictText, text) : null;
  const conflictStats = conflictDiff ? diffStats(conflictDiff) : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={BTN_PRIMARY} onClick={submit} disabled={!dirty || !validation.ok || save.isPending}>
            {save.isPending ? "Saving…" : "Save"}
          </button>
          <button type="button" className={BTN} disabled={!dirty || save.isPending} onClick={() => setDraft(null)}>
            Revert
          </button>
          <button
            type="button"
            className={BTN}
            onClick={() => setParams({ view: historyOpen ? null : "history" }, "push")}
          >
            History
          </button>
          <span className="rounded-full border border-sw-line px-2 py-1 font-mono text-xs text-sw-muted">
            {latest ? `Version ${latest.version}` : "No config"}
          </span>
        </div>
        <StaleStamp updatedAt={query.dataUpdatedAt} intervalMs={30_000} />
      </div>

      {query.isPending ? (
        <div aria-busy="true" aria-label="Loading config editor" className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-8"><RowsSkeleton rows={14} /></div>
          <div className="lg:col-span-4"><RowsSkeleton rows={6} /></div>
        </div>
      ) : query.isError ? (
        <ViewError error={query.error} onRetry={() => void query.refetch()} />
      ) : !latest && draft === null ? (
        <EmptyState
          title="No config found."
          description="Start from the template with stack, icp, offer and state sections."
          action={
            <button type="button" className={BTN_PRIMARY} onClick={() => setDraft(JSON.stringify(TEMPLATE, null, 2))}>
              Start from template
            </button>
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-12">
          <section className={`${CARD} lg:col-span-8`} aria-labelledby="editor-heading">
            <h2 id="editor-heading" className="text-sm font-medium">
              JSON editor
            </h2>
            <textarea
              aria-label="Pipeline config JSON"
              spellCheck={false}
              className="mt-3 h-[32rem] w-full resize-y rounded-md border border-sw-line bg-sw-surface p-3 font-mono text-xs leading-relaxed"
              value={text}
              onChange={(event) => {
                setSavedVersion(null);
                setDraft(event.target.value);
              }}
            />
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                className={BTN}
                onClick={() => {
                  setValidationTick((tick) => tick + 1);
                  setValidatedAt(Date.now());
                }}
              >
                Validate
              </button>
              <span className="font-mono text-xs text-sw-muted">
                {text.length} characters · {dirty ? "unsaved changes" : "matches saved version"}
              </span>
            </div>
          </section>

          <div className="space-y-4 lg:col-span-4">
            <section className={CARD} aria-labelledby="validation-heading">
              <h2 id="validation-heading" className="text-sm font-medium">
                Validation
              </h2>
              {validatedAt !== null && (
                <p className="mt-2 font-mono text-xs text-sw-muted">
                  Validation ran at {new Date(validatedAt).toLocaleTimeString()}.
                </p>
              )}
              {validation.ok ? (
                <p role="status" className="mt-2 font-mono text-xs text-sw-accent">
                  Valid config. Sections stack, icp, offer and state are present and no raw secrets were found.
                </p>
              ) : (
                <ul role="alert" className="mt-2 space-y-1 font-mono text-xs text-sw-alert">
                  {validation.errors.map((message) => (
                    <li key={message}>{message}</li>
                  ))}
                </ul>
              )}
              <p className="mt-3 text-xs text-sw-fg2">
                Secrets must be references such as <span className="font-mono">secretRef:openai</span>, never raw values.
              </p>
            </section>

            <section className={CARD} aria-labelledby="current-version-heading">
              <h2 id="current-version-heading" className="text-sm font-medium">
                Current version
              </h2>
              {latest ? (
                <dl className="mt-2 grid grid-cols-[7rem_1fr] gap-2 text-sm">
                  <dt className="text-sw-muted">Version</dt>
                  <dd className="font-mono">{latest.version}</dd>
                  <dt className="text-sw-muted">Author</dt>
                  <dd className="break-all font-mono text-xs">{latest.authorId}</dd>
                  <dt className="text-sw-muted">Saved</dt>
                  <dd className="font-mono text-xs">{new Date(latest.createdAt).toLocaleString()}</dd>
                </dl>
              ) : (
                <p className="mt-2 text-sm text-sw-fg2">No version saved yet.</p>
              )}
              {savedVersion !== null && (
                <p role="status" className="mt-2 font-mono text-xs text-sw-accent">
                  Saved as version {savedVersion}.
                </p>
              )}
              {parts && (
                <div role="alert" data-testid="config-save-error" className="mt-3 rounded-md border border-sw-alert p-3 font-mono text-xs">
                  <p className="text-sw-alert">{parts.message}</p>
                  <p className="mt-1 text-sw-muted">
                    Code {parts.code}
                    {parts.requestId ? ` · Request ID ${parts.requestId}` : ""}
                  </p>
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {conflict && conflictDiff && conflictStats && conflictText !== null && (
        <section className={`${CARD} space-y-3`} aria-labelledby="conflict-heading">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="conflict-heading" className="text-sm font-medium text-sw-alert">
              CONFIG_CONFLICT · server version {conflict.version}
            </h2>
            <button
              type="button"
              className={BTN}
              onClick={() => {
                setDraft(null);
                save.reset();
                void query.refetch();
              }}
            >
              Load server version
            </button>
          </div>
          <p className="font-mono text-xs text-sw-muted">
            Server version {conflict.version} saved {conflict.createdAt ? new Date(conflict.createdAt).toLocaleString() : "recently"} by{" "}
            {conflict.authorId || "another member"}. {conflictStats.added} lines added, {conflictStats.removed} lines removed relative to your editor.
            Comparison: server → editor.
          </p>
          <pre className="max-h-80 overflow-auto rounded-md border border-sw-line bg-sw-surface p-3 font-mono text-xs leading-relaxed">
            {conflictDiff.map((line, index) => (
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
        </section>
      )}

      <SlideOverDrawer open={historyOpen} title="Config history" onClose={closeHistory}>
        {history.length === 0 ? (
          <p className="text-sm text-sw-fg2">No saved versions yet.</p>
        ) : (
          <ul className="space-y-2">
            {history.map((record) => (
              <li key={record.id} className="rounded-md border border-sw-line p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-sm">Version {record.version}</span>
                  <button
                    type="button"
                    className={BTN}
                    onClick={() => {
                      setDraft(JSON.stringify(record.config, null, 2));
                      closeHistory();
                    }}
                  >
                    Load into editor
                  </button>
                </div>
                <p className="mt-1 font-mono text-xs text-sw-muted">
                  {new Date(record.createdAt).toLocaleString()} · {record.authorId}
                </p>
              </li>
            ))}
          </ul>
        )}
      </SlideOverDrawer>
    </div>
  );
}

export function ConfigEditorView() {
  return (
    <Suspense
      fallback={
        <div aria-busy="true" aria-label="Loading config editor" className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-8"><RowsSkeleton rows={14} /></div>
          <div className="lg:col-span-4"><RowsSkeleton rows={6} /></div>
        </div>
      }
    >
      <Body />
    </Suspense>
  );
}
