"use client";
import React, { Suspense, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, KeyRound, Plus, Trash2 } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { SlideOverDrawer } from "@/components/ui/SlideOverDrawer";
import { PERMISSIONS, type Permission } from "@/config/rbac";
import { api } from "@/lib/apiClient";
import { keys } from "@/lib/queryKeys";
import { useRoleGate } from "@/hooks/useRoleGate";
import {
  BTN, BTN_DANGER, BTN_PRIMARY, CARD, INPUT, RowsSkeleton, StaleStamp, ViewError, errorParts,
} from "./viewState";

interface ApiKeyDto {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  createdAt: string;
  lastUsedAt: string | null;
}
interface ConnectionDto {
  id: string;
  provider: string;
  baseUrl: string;
  status: string;
  testedAt: string | null;
}
const PROVIDERS = ["firecrawl", "attio", "leadmagic", "millionverifier"] as const;

function Body() {
  const { role } = useRoleGate();
  const client = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [keyName, setKeyName] = useState("");
  const [scopes, setScopes] = useState<Permission[]>(["app:read"]);
  const [rotateNote, setRotateNote] = useState<string | null>(null);
  const [createdSecret, setCreatedSecret] = useState<{ name: string; secret: string } | null>(null);
  const [secretCopied, setSecretCopied] = useState(false);
  const [confirmRevoke, setConfirmRevoke] = useState<string | null>(null);
  const [secrets, setSecrets] = useState<Record<string, string>>({});
  const [connectionErrors, setConnectionErrors] = useState<Record<string, string | null>>({});
  const [confirmConnectionRemove, setConfirmConnectionRemove] = useState<string | null>(null);

  const keysQuery = useQuery({
    queryKey: keys.apiKeys,
    queryFn: ({ signal }) => api<ApiKeyDto[]>("api-keys", { signal }),
  });
  const connectionsQuery = useQuery({
    queryKey: keys.connections,
    queryFn: ({ signal }) => api<ConnectionDto[]>("connections", { signal }),
  });
  const apiKeys = keysQuery.data?.data ?? [];
  const connections = connectionsQuery.data?.data ?? [];
  const connectionByProvider = new Map(connections.map((connection) => [connection.provider, connection]));

  const invalidateKeys = () => void client.invalidateQueries({ queryKey: keys.apiKeys });
  const invalidateConnections = () => void client.invalidateQueries({ queryKey: keys.connections });

  const createKey = useMutation({
    mutationFn: (body: { name: string; scopes: Permission[] }) => api<{ id: string; secret: string }>("api-keys", { method: "POST", json: body }),
    onSuccess: (result, variables) => {
      invalidateKeys();
      setCreateOpen(false);
      setRotateNote(null);
      setKeyName("");
      setCreatedSecret({ name: variables.name, secret: result.data.secret });
      setSecretCopied(false);
    },
  });
  const revokeKey = useMutation({
    mutationFn: (id: string) => api<null>(`api-keys?id=${encodeURIComponent(id)}`, { method: "DELETE" }),
    onSuccess: () => {
      setConfirmRevoke(null);
      invalidateKeys();
    },
  });
  const saveConnection = useMutation({
    mutationFn: ({ provider, secret }: { provider: string; secret: string }) =>
      api<ConnectionDto>("connections", { method: "POST", json: { provider, secret } }),
    onSuccess: (_data, variables) => {
      invalidateConnections();
      setSecrets((current) => ({ ...current, [variables.provider]: "" }));
      setConnectionErrors((current) => ({ ...current, [variables.provider]: null }));
    },
    onError: (error, variables) => {
      const parts = errorParts(error);
      setConnectionErrors((current) => ({
        ...current,
        [variables.provider]: `${parts.message} · Code ${parts.code}${parts.requestId ? ` · Request ID ${parts.requestId}` : ""}`,
      }));
    },
  });
  const testConnection = useMutation({
    mutationFn: (id: string) => api<{ status: string }>(`connections/${id}/test`, { method: "POST" }),
    onSuccess: (_data, id) => {
      invalidateConnections();
      const provider = connections.find((connection) => connection.id === id)?.provider ?? "";
      setConnectionErrors((current) => ({ ...current, [provider]: null }));
    },
    onError: (error, id) => {
      const parts = errorParts(error);
      const provider = connections.find((connection) => connection.id === id)?.provider ?? "";
      setConnectionErrors((current) => ({
        ...current,
        [provider]: `${parts.message} · Code ${parts.code}${parts.requestId ? ` · Request ID ${parts.requestId}` : ""}`,
      }));
      invalidateConnections();
    },
  });
  const removeConnection = useMutation({
    mutationFn: (id: string) => api<null>(`connections?id=${encodeURIComponent(id)}`, { method: "DELETE" }),
    onSuccess: () => {
      setConfirmConnectionRemove(null);
      invalidateConnections();
    },
  });

  const openCreate = () => {
    createKey.reset();
    setRotateNote(null);
    setKeyName("");
    setScopes(["app:read"]);
    setCreateOpen(true);
  };
  const openRotate = (key: ApiKeyDto) => {
    createKey.reset();
    setKeyName(key.name);
    setScopes(key.scopes.filter((scope): scope is Permission => (PERMISSIONS as readonly string[]).includes(scope)));
    setRotateNote(`Rotate "${key.name}" (prefix ${key.prefix}): create the replacement, deploy it, then revoke the old key.`);
    setCreateOpen(true);
  };
  const toggleScope = (scope: Permission) =>
    setScopes((current) => (current.includes(scope) ? current.filter((value) => value !== scope) : [...current, scope]));

  const keyError = createKey.error ? errorParts(createKey.error) : revokeKey.error ? errorParts(revokeKey.error) : null;

  if (keysQuery.isPending || connectionsQuery.isPending) {
    return (
      <div aria-busy="true" aria-label="Loading integrations" className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7"><RowsSkeleton rows={8} /></div>
        <div className="lg:col-span-5"><RowsSkeleton rows={8} /></div>
      </div>
    );
  }
  const queryError = keysQuery.error ?? connectionsQuery.error;
  if (queryError) {
    return (
      <ViewError
        error={queryError}
        onRetry={() => {
          void keysQuery.refetch();
          void connectionsQuery.refetch();
        }}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-sw-fg2">Secrets are shown once on creation. Raw values are never returned again.</p>
        <StaleStamp updatedAt={Math.max(keysQuery.dataUpdatedAt, connectionsQuery.dataUpdatedAt)} intervalMs={30_000} />
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <section className={`${CARD} space-y-3 lg:col-span-7`} aria-labelledby="api-keys-heading">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="api-keys-heading" className="text-sm font-medium">
              API keys
            </h2>
            <button type="button" className={BTN_PRIMARY} onClick={openCreate}>
              <Plus className="h-3.5 w-3.5" aria-hidden /> Create key
            </button>
          </div>
          {keyError && (
            <div role="alert" className="rounded-md border border-sw-alert p-3 font-mono text-xs">
              <p className="text-sw-alert">{keyError.message}</p>
              <p className="mt-1 text-sw-muted">
                Code {keyError.code}
                {keyError.requestId ? ` · Request ID ${keyError.requestId}` : ""}
              </p>
            </div>
          )}
          {apiKeys.length === 0 ? (
            connections.length === 0 ? (
              <EmptyState
                title="No keys or connections."
                description="Create an API key for automation or connect a provider."
                action={
                  <button type="button" className={BTN_PRIMARY} onClick={openCreate}>
                    Create key
                  </button>
                }
              />
            ) : (
              <p className="text-sm text-sw-fg2">No API keys yet. Create one for automation or MCP tools.</p>
            )
          ) : (
            <div className="overflow-x-auto rounded-lg border border-sw-line">
              <table className="w-full text-sm">
                <caption className="sr-only">API keys</caption>
                <thead className="bg-sw-surface text-xs uppercase text-sw-muted">
                  <tr>
                    <th scope="col" className="px-3 py-2 text-left">Name</th>
                    <th scope="col" className="px-3 py-2 text-left">Prefix</th>
                    <th scope="col" className="px-3 py-2 text-left">Scopes</th>
                    <th scope="col" className="px-3 py-2 text-left">Last used</th>
                    <th scope="col" className="px-3 py-2 text-left">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {apiKeys.map((key) => (
                    <tr key={key.id} className="border-t border-sw-line">
                      <td className="px-3 py-2 font-medium">{key.name}</td>
                      <td className="px-3 py-2 font-mono text-xs">{key.prefix}…</td>
                      <td className="px-3 py-2 font-mono text-[11px] text-sw-fg2">{key.scopes.join(", ")}</td>
                      <td className="px-3 py-2 font-mono text-xs text-sw-muted">{key.lastUsedAt ? new Date(key.lastUsedAt).toLocaleString() : "Never"}</td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap gap-2">
                          <button type="button" className={BTN} onClick={() => openRotate(key)}>
                            <KeyRound className="h-3.5 w-3.5" aria-hidden /> Rotate
                          </button>
                          {confirmRevoke === key.id ? (
                            <>
                              <button type="button" className={BTN_DANGER} disabled={revokeKey.isPending} onClick={() => revokeKey.mutate(key.id)}>
                                {revokeKey.isPending ? "Revoking…" : "Confirm revoke"}
                              </button>
                              <button type="button" className={BTN} onClick={() => setConfirmRevoke(null)}>
                                Cancel
                              </button>
                            </>
                          ) : (
                            <button type="button" className={BTN_DANGER} onClick={() => setConfirmRevoke(key.id)}>
                              <Trash2 className="h-3.5 w-3.5" aria-hidden /> Revoke
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className={`${CARD} space-y-3 lg:col-span-5`} aria-labelledby="connections-heading">
          <h2 id="connections-heading" className="text-sm font-medium">
            Provider connections
          </h2>
          <ul className="space-y-3">
            {PROVIDERS.map((provider) => {
              const connection = connectionByProvider.get(provider);
              const error = connectionErrors[provider];
              return (
                <li key={provider} className="space-y-2 rounded-md border border-sw-line p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-sm">{provider}</span>
                    {connection ? (
                      <span
                        className={`font-mono text-xs ${
                          connection.status === "connected" ? "text-sw-accent" : connection.status === "failed" ? "text-sw-alert" : "text-sw-muted"
                        }`}
                      >
                        {connection.status}
                      </span>
                    ) : (
                      <span className="font-mono text-xs text-sw-muted">not connected</span>
                    )}
                  </div>
                  {connection && (
                    <p className="font-mono text-[11px] text-sw-muted">
                      {connection.baseUrl} · tested {connection.testedAt ? new Date(connection.testedAt).toLocaleString() : "never"}
                    </p>
                  )}
                  {connection ? (
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className={BTN} disabled={testConnection.isPending} onClick={() => testConnection.mutate(connection.id)}>
                        {testConnection.isPending && testConnection.variables === connection.id ? "Testing…" : "Test connection"}
                      </button>
                      {confirmConnectionRemove === connection.id ? (
                        <>
                          <button type="button" className={BTN_DANGER} disabled={removeConnection.isPending} onClick={() => removeConnection.mutate(connection.id)}>
                            {removeConnection.isPending ? "Removing…" : "Confirm remove"}
                          </button>
                          <button type="button" className={BTN} onClick={() => setConfirmConnectionRemove(null)}>
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button type="button" className={BTN_DANGER} onClick={() => setConfirmConnectionRemove(connection.id)}>
                          Remove
                        </button>
                      )}
                    </div>
                  ) : (
                    <form
                      className="flex flex-wrap items-end gap-2"
                      onSubmit={(event) => {
                        event.preventDefault();
                        const secret = (secrets[provider] ?? "").trim();
                        if (secret.length < 8) {
                          setConnectionErrors((current) => ({ ...current, [provider]: "Secret must be at least 8 characters." }));
                          return;
                        }
                        saveConnection.mutate({ provider, secret });
                      }}
                    >
                      <label className="text-xs text-sw-muted">
                        API secret
                        <input
                          className={`${INPUT} mt-1 block h-8 w-48`}
                          type="password"
                          autoComplete="off"
                          value={secrets[provider] ?? ""}
                          onChange={(event) => setSecrets((current) => ({ ...current, [provider]: event.target.value }))}
                          minLength={8}
                          maxLength={500}
                          required
                        />
                      </label>
                      <button type="submit" className={BTN} disabled={saveConnection.isPending}>
                        {saveConnection.isPending && saveConnection.variables?.provider === provider ? "Saving…" : "Connect"}
                      </button>
                    </form>
                  )}
                  {error && (
                    <p role="alert" className="font-mono text-xs text-sw-alert">
                      {error}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-sw-fg2">
            Secrets are encrypted at rest with AES-256-GCM. A test connection performs an outbound probe to the provider.
          </p>
        </section>
      </div>

      <SlideOverDrawer
        open={createOpen}
        title={rotateNote ? "Rotate API key" : "Create API key"}
        onClose={() => setCreateOpen(false)}
      >
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (!keyName.trim() || scopes.length === 0) return;
            createKey.mutate({ name: keyName.trim(), scopes });
          }}
        >
          {rotateNote && <p className="rounded-md border border-sw-line p-3 text-xs text-sw-fg2">{rotateNote}</p>}
          <label className="block text-sm">
            Name
            <input className={`${INPUT} mt-1 w-full`} value={keyName} onChange={(event) => setKeyName(event.target.value)} required maxLength={80} />
          </label>
          <fieldset>
            <legend className="text-sm">Scopes</legend>
            <div className="mt-2 space-y-1.5">
              {PERMISSIONS.map((scope) => (
                <label key={scope} className="flex items-center gap-2 font-mono text-xs">
                  <input type="checkbox" checked={scopes.includes(scope)} onChange={() => toggleScope(scope)} />
                  {scope}
                </label>
              ))}
            </div>
            <p className="mt-2 text-xs text-sw-fg2">A key can never exceed the scopes of your role ({role}).</p>
          </fieldset>
          {keyError && createKey.error && (
            <div role="alert" className="rounded-md border border-sw-alert p-3 font-mono text-xs">
              <p className="text-sw-alert">{keyError.message}</p>
              <p className="mt-1 text-sw-muted">
                Code {keyError.code}
                {keyError.requestId ? ` · Request ID ${keyError.requestId}` : ""}
              </p>
            </div>
          )}
          <button type="submit" className={BTN_PRIMARY} disabled={createKey.isPending || scopes.length === 0}>
            {createKey.isPending ? "Creating…" : "Create key"}
          </button>
        </form>
      </SlideOverDrawer>

      <SlideOverDrawer open={createdSecret !== null} title="API key created" onClose={() => setCreatedSecret(null)}>
        {createdSecret && (
          <div className="space-y-4">
            <p className="text-sm">
              Copy the secret for <span className="font-mono">{createdSecret.name}</span> now. It is shown once and cannot be recovered.
            </p>
            <pre className="overflow-x-auto rounded-md border border-sw-active bg-sw-surface p-3 font-mono text-xs">{createdSecret.secret}</pre>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={BTN_PRIMARY}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(createdSecret.secret);
                    setSecretCopied(true);
                    window.setTimeout(() => setSecretCopied(false), 1500);
                  } catch {
                    setSecretCopied(false);
                  }
                }}
              >
                <Copy className="h-3.5 w-3.5" aria-hidden /> {secretCopied ? "Copied" : "Copy secret"}
              </button>
              <button type="button" className={BTN} onClick={() => setCreatedSecret(null)}>
                Close
              </button>
            </div>
            <p className="text-xs text-sw-fg2">Send the key as Authorization: Bearer &lt;secret&gt;. Revoke it here at any time.</p>
          </div>
        )}
      </SlideOverDrawer>
    </div>
  );
}

export function IntegrationsView() {
  return (
    <Suspense
      fallback={
        <div aria-busy="true" aria-label="Loading integrations" className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-7"><RowsSkeleton rows={8} /></div>
          <div className="lg:col-span-5"><RowsSkeleton rows={8} /></div>
        </div>
      }
    >
      <Body />
    </Suspense>
  );
}
