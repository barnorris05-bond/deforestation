"use client";
import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Trash2, UserPlus } from "lucide-react";
import { DataTable, type Column, type TableState } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/EmptyState";
import { SlideOverDrawer } from "@/components/ui/SlideOverDrawer";
import { PERMISSIONS, ROLES, ROLE_PERMISSIONS, type Role } from "@/config/rbac";
import { api } from "@/lib/apiClient";
import { keys } from "@/lib/queryKeys";
import { useRoleGate } from "@/hooks/useRoleGate";
import { useTabQuerySync } from "@/hooks/useTabQuerySync";
import {
  BTN, BTN_DANGER, BTN_PRIMARY, CARD, INPUT, RowsSkeleton, StaleStamp, ViewError, errorParts,
} from "./viewState";

interface MemberDto {
  id: string;
  userId: string;
  role: Role;
  lastActiveAt: string | null;
  user: { name: string; email: string };
}
interface InviteDto { id: string; email: string; role: Role; expiresAt: string }
interface MembersData { members: MemberDto[]; invites: InviteDto[] }

function Body() {
  const { get, setParams } = useTabQuerySync();
  const { role } = useRoleGate();
  const client = useQueryClient();
  const item = get("item");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<Role>("viewer");
  const [inviteToken, setInviteToken] = useState<string | null>(null);
  const [tokenCopied, setTokenCopied] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const query = useQuery({
    queryKey: keys.members,
    queryFn: ({ signal }) => api<MembersData>("members", { signal }),
  });
  const members = useMemo(() => query.data?.data.members ?? [], [query.data]);
  const invites = useMemo(() => query.data?.data.invites ?? [], [query.data]);
  const selected = members.find((member) => member.id === item) ?? null;

  useEffect(() => {
    setConfirmRemove(false);
    removeMember.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item]);

  const invalidate = () => void client.invalidateQueries({ queryKey: keys.members });
  const changeRole = useMutation({
    mutationFn: ({ id, next }: { id: string; next: Role }) => api<null>(`members/${id}`, { method: "PATCH", json: { role: next } }),
    onSuccess: invalidate,
  });
  const removeMember = useMutation({
    mutationFn: (id: string) => api<null>(`members/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      invalidate();
      setParams({ item: null });
    },
  });
  const invite = useMutation({
    mutationFn: (body: { email: string; role: Role }) => api<{ token: string }>("members", { method: "POST", json: body }),
    onSuccess: (result) => {
      setInviteToken(result.data.token);
      invalidate();
    },
  });

  const columns = useMemo<Column<MemberDto>[]>(
    () => [
      { id: "name", header: "Name", accessor: (row) => row.user.name, sortable: true },
      { id: "email", header: "Email", accessor: (row) => row.user.email, sortable: true },
      {
        id: "role",
        header: "Role",
        accessor: (row) => row.role,
        sortable: true,
        filterable: false,
        cell: (row) => (
          <label className="flex items-center gap-2">
            <span className="sr-only">Role for {row.user.email}</span>
            <select
              className={`${INPUT} h-8`}
              value={row.role}
              disabled={changeRole.isPending}
              onChange={(event) => changeRole.mutate({ id: row.id, next: event.target.value as Role })}
            >
              {ROLES.filter((value) => value !== "owner" || role === "owner" || row.role === "owner").map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
        ),
      },
      {
        id: "lastActiveAt",
        header: "Last active",
        accessor: (row) => row.lastActiveAt ?? null,
        sortable: true,
        cell: (row) => (
          <span className="font-mono text-xs">{row.lastActiveAt ? new Date(row.lastActiveAt).toLocaleString() : "—"}</span>
        ),
      },
    ],
    [changeRole, role],
  );

  const [sortId, sortDir] = (get("sort") ?? "").split(":");
  const state: TableState = {
    query: get("q") ?? "",
    sort: sortId ? { id: sortId, dir: sortDir === "desc" ? "desc" : "asc" } : null,
    page: Number(get("page")) || 1,
  };

  const roleParts = changeRole.error ? errorParts(changeRole.error) : null;
  const inviteParts = invite.error ? errorParts(invite.error) : null;
  const removeParts = removeMember.error ? errorParts(removeMember.error) : null;

  const openInvite = () => {
    invite.reset();
    setInviteToken(null);
    setTokenCopied(false);
    setEmail("");
    setInviteRole("viewer");
    setInviteOpen(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={BTN_PRIMARY} onClick={openInvite}>
            <UserPlus className="h-3.5 w-3.5" aria-hidden /> Invite member
          </button>
          <span className="font-mono text-xs text-sw-muted">{members.length} members · {invites.length} open invites</span>
        </div>
        <StaleStamp updatedAt={query.dataUpdatedAt} intervalMs={30_000} />
      </div>

      {roleParts && (
        <div role="alert" data-testid="role-error" className="rounded-md border border-sw-alert p-3 font-mono text-xs">
          <p className="text-sw-alert">{roleParts.message}</p>
          <p className="mt-1 text-sw-muted">
            Code {roleParts.code}
            {roleParts.requestId ? ` · Request ID ${roleParts.requestId}` : ""}
          </p>
        </div>
      )}

      {query.isPending ? (
        <div aria-busy="true" aria-label="Loading members" className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-8"><RowsSkeleton rows={8} /></div>
          <div className="lg:col-span-4"><RowsSkeleton rows={8} /></div>
        </div>
      ) : query.isError ? (
        <ViewError error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            {members.length <= 1 ? (
              <EmptyState
                title="Only you are here."
                description="Invite a teammate and assign a role to share this workspace."
                action={
                  <button type="button" className={BTN_PRIMARY} onClick={openInvite}>
                    Invite
                  </button>
                }
              />
            ) : (
              <DataTable
                caption="Workspace members"
                rows={members}
                columns={columns}
                rowKey={(row) => row.id}
                state={state}
                onStateChange={(next) =>
                  setParams({
                    q: next.query,
                    sort: next.sort ? `${next.sort.id}:${next.sort.dir}` : null,
                    page: next.page > 1 ? next.page : null,
                  })
                }
                onRowOpen={(row) => setParams({ item: row.id }, "push")}
                emptyTitle="No members match"
              />
            )}

            <section className={CARD} aria-labelledby="invites-heading">
              <h2 id="invites-heading" className="text-sm font-medium">
                Open invites
              </h2>
              {invites.length === 0 ? (
                <p className="mt-2 text-sm text-sw-fg2">No invites are waiting to be accepted.</p>
              ) : (
                <ul className="mt-3 divide-y divide-sw-line text-sm">
                  {invites.map((inviteItem) => (
                    <li key={inviteItem.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <span className="font-mono text-xs">{inviteItem.email}</span>
                      <span className="font-mono text-xs text-sw-muted">
                        {inviteItem.role} · expires {new Date(inviteItem.expiresAt).toLocaleString()}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <section className={`${CARD} lg:col-span-4`} aria-labelledby="permission-matrix-heading">
            <h2 id="permission-matrix-heading" className="text-sm font-medium">
              Permission matrix
            </h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-xs">
                <caption className="sr-only">Role permission matrix</caption>
                <thead className="text-sw-muted">
                  <tr>
                    <th scope="col" className="px-1.5 py-1.5 text-left font-medium">Permission</th>
                    {ROLES.map((value) => (
                      <th key={value} scope="col" className="px-1.5 py-1.5 text-center font-mono font-medium">
                        {value.slice(0, 3)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {PERMISSIONS.map((permission) => (
                    <tr key={permission} className="border-t border-sw-line">
                      <td className="px-1.5 py-1.5 font-mono text-[11px]">{permission}</td>
                      {ROLES.map((value) => (
                        <td key={value} className="px-1.5 py-1.5 text-center">
                          {ROLE_PERMISSIONS[value].has(permission) ? (
                            <span className="text-sw-accent" aria-label={`${value} allowed`}>✓</span>
                          ) : (
                            <span className="text-sw-muted" aria-label={`${value} denied`}>—</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-sw-fg2">Hidden controls are UX only. Every route handler re-checks the permission on the server.</p>
          </section>
        </div>
      )}

      <SlideOverDrawer open={selected !== null} title={selected ? selected.user.name : ""} onClose={() => setParams({ item: null })}>
        {selected && (
          <div className="space-y-4">
            <dl className="grid grid-cols-[7rem_1fr] gap-2 text-sm">
              <dt className="text-sw-muted">Email</dt>
              <dd className="break-all font-mono text-xs">{selected.user.email}</dd>
              <dt className="text-sw-muted">Role</dt>
              <dd className="font-mono text-xs">{selected.role}</dd>
              <dt className="text-sw-muted">User ID</dt>
              <dd className="break-all font-mono text-xs">{selected.userId}</dd>
              <dt className="text-sw-muted">Member ID</dt>
              <dd className="break-all font-mono text-xs">{selected.id}</dd>
              <dt className="text-sw-muted">Last active</dt>
              <dd className="font-mono text-xs">{selected.lastActiveAt ? new Date(selected.lastActiveAt).toLocaleString() : "—"}</dd>
            </dl>
            {removeParts && (
              <div role="alert" className="rounded-md border border-sw-alert p-3 font-mono text-xs">
                <p className="text-sw-alert">{removeParts.message}</p>
                <p className="mt-1 text-sw-muted">
                  Code {removeParts.code}
                  {removeParts.requestId ? ` · Request ID ${removeParts.requestId}` : ""}
                </p>
              </div>
            )}
            <div className="border-t border-sw-line pt-3">
              {confirmRemove ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm">Remove this member from the workspace?</span>
                  <button type="button" className={BTN_DANGER} disabled={removeMember.isPending} onClick={() => removeMember.mutate(selected.id)}>
                    {removeMember.isPending ? "Removing…" : "Confirm remove"}
                  </button>
                  <button type="button" className={BTN} onClick={() => setConfirmRemove(false)}>
                    Cancel
                  </button>
                </div>
              ) : (
                <button type="button" className={BTN_DANGER} onClick={() => setConfirmRemove(true)}>
                  <Trash2 className="h-3.5 w-3.5" aria-hidden /> Remove member
                </button>
              )}
              <p className="mt-2 text-xs text-sw-fg2">The server blocks removing or demoting the final owner with LAST_OWNER.</p>
            </div>
          </div>
        )}
      </SlideOverDrawer>

      <SlideOverDrawer open={inviteOpen} title="Invite member" onClose={() => setInviteOpen(false)}>
        {inviteToken ? (
          <div className="space-y-4">
            <p className="text-sm">Invite token created for {email}. Share it once; it expires in 72 hours.</p>
            <pre className="overflow-x-auto rounded-md border border-sw-line bg-sw-surface p-3 font-mono text-xs">{inviteToken}</pre>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={BTN}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(inviteToken);
                    setTokenCopied(true);
                    window.setTimeout(() => setTokenCopied(false), 1500);
                  } catch {
                    setTokenCopied(false);
                  }
                }}
              >
                <Copy className="h-3.5 w-3.5" aria-hidden /> {tokenCopied ? "Copied" : "Copy token"}
              </button>
              <button type="button" className={BTN_PRIMARY} onClick={() => setInviteOpen(false)}>
                Done
              </button>
            </div>
            <p className="text-xs text-sw-fg2">The member accepts the invite with POST /api/auth/invite using the token, name and a password of at least 12 characters.</p>
          </div>
        ) : (
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              invite.mutate({ email: email.trim().toLowerCase(), role: inviteRole });
            }}
          >
            <label className="block text-sm">
              Email
              <input className={`${INPUT} mt-1 w-full`} type="email" value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={254} />
            </label>
            <label className="block text-sm">
              Role
              <select className={`${INPUT} mt-1 w-full`} value={inviteRole} onChange={(event) => setInviteRole(event.target.value as Role)}>
                {ROLES.filter((value) => value !== "owner" || role === "owner").map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>
            {inviteParts && (
              <div role="alert" className="rounded-md border border-sw-alert p-3 font-mono text-xs">
                <p className="text-sw-alert">{inviteParts.message}</p>
                <p className="mt-1 text-sw-muted">
                  Code {inviteParts.code}
                  {inviteParts.requestId ? ` · Request ID ${inviteParts.requestId}` : ""}
                </p>
              </div>
            )}
            <button type="submit" className={BTN_PRIMARY} disabled={invite.isPending}>
              {invite.isPending ? "Inviting…" : "Create invite"}
            </button>
          </form>
        )}
      </SlideOverDrawer>
    </div>
  );
}

export function AccessView() {
  return (
    <Suspense
      fallback={
        <div aria-busy="true" aria-label="Loading members" className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-8"><RowsSkeleton rows={8} /></div>
          <div className="lg:col-span-4"><RowsSkeleton rows={8} /></div>
        </div>
      }
    >
      <Body />
    </Suspense>
  );
}
