"use client";
import React, { useMemo, useState } from "react";
import { ChevronDown, ChevronsUpDown, ChevronUp } from "lucide-react";
import { EmptyState } from "./EmptyState";

export type CellValue = string | number | boolean | null;

export interface Column<T> {
  id: string;
  header: string;
  accessor: (row: T) => CellValue;
  cell?: (row: T) => React.ReactNode;
  sortable?: boolean;
  filterable?: boolean;
  align?: "left" | "right";
}

export interface TableState {
  query: string;
  sort: { id: string; dir: "asc" | "desc" } | null;
  page: number;
}

interface Props<T> {
  rows: readonly T[];
  columns: readonly Column<T>[];
  rowKey: (row: T) => string;
  caption: string;
  pageSize?: number;
  state?: TableState;
  onStateChange?: (next: TableState) => void;
  onRowOpen?: (row: T) => void;
  loading?: boolean;
  emptyTitle?: string;
}

function compare(a: CellValue, b: CellValue): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
}

export function DataTable<T>({
  rows, columns, rowKey, caption, pageSize = 20, state, onStateChange, onRowOpen, loading, emptyTitle = "No records",
}: Props<T>) {
  const [local, setLocal] = useState<TableState>({ query: "", sort: null, page: 1 });
  const current = state ?? local;
  const update = (patch: Partial<TableState>) => {
    const next = { ...current, ...patch };
    if (onStateChange) onStateChange(next);
    else setLocal(next);
  };

  const processed = useMemo(() => {
    const q = current.query.trim().toLowerCase();
    let out = q
      ? rows.filter((row) => columns.some((c) => c.filterable !== false && String(c.accessor(row) ?? "").toLowerCase().includes(q)))
      : [...rows];
    const column = columns.find((c) => c.id === current.sort?.id);
    if (column && current.sort) {
      const sign = current.sort.dir === "asc" ? 1 : -1;
      out = [...out].sort((a, b) => {
        const x = column.accessor(a);
        const y = column.accessor(b);
        if (x === null) return y === null ? 0 : 1;
        if (y === null) return -1;
        return compare(x, y) * sign;
      });
    }
    return out;
  }, [rows, columns, current.query, current.sort]);

  const pages = Math.max(1, Math.ceil(processed.length / pageSize));
  const page = Math.min(Math.max(1, current.page), pages);
  const visible = processed.slice((page - 1) * pageSize, page * pageSize);

  const toggleSort = (id: string) => {
    const sort = current.sort?.id !== id ? { id, dir: "asc" as const }
      : current.sort.dir === "asc" ? { id, dir: "desc" as const }
      : null;
    update({ sort, page: 1 });
  };

  if (loading) {
    return (
      <div aria-busy="true" aria-label={`Loading ${caption}`} className="space-y-2">
        {Array.from({ length: 6 }, (_, i) => <div key={i} className="h-10 animate-pulse rounded bg-sw-surface" />)}
      </div>
    );
  }

  const pager = "rounded-md border border-sw-line px-3 py-1 disabled:opacity-40";

  return (
    <div className="space-y-3">
      <input
        type="search"
        aria-label={`Filter ${caption}`}
        placeholder="Filter"
        value={current.query}
        onChange={(e) => update({ query: e.target.value, page: 1 })}
        className="h-9 w-full max-w-xs rounded-md border border-sw-line bg-transparent px-3 text-sm"
      />
      {visible.length === 0 ? (
        <EmptyState
          title={current.query ? "No matches" : emptyTitle}
          action={current.query ? <button className={pager} onClick={() => update({ query: "", page: 1 })}>Clear filter</button> : undefined}
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-sw-line">
          <table className="w-full text-sm">
            <caption className="sr-only">{caption}</caption>
            <thead className="bg-sw-surface text-xs uppercase text-sw-muted">
              <tr>
                {columns.map((c) => {
                  const dir = current.sort?.id === c.id ? current.sort.dir : null;
                  const Icon = dir === "asc" ? ChevronUp : dir === "desc" ? ChevronDown : ChevronsUpDown;
                  return (
                    <th key={c.id} scope="col" aria-sort={dir === "asc" ? "ascending" : dir === "desc" ? "descending" : undefined} className={`px-3 py-2 ${c.align === "right" ? "text-right" : "text-left"}`}>
                      {c.sortable ? (
                        <button className="inline-flex items-center gap-1 uppercase" onClick={() => toggleSort(c.id)}>
                          {c.header}<Icon className="h-3 w-3" aria-hidden />
                        </button>
                      ) : c.header}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => (
                <tr
                  key={rowKey(row)}
                  tabIndex={onRowOpen ? 0 : undefined}
                  onClick={onRowOpen ? () => onRowOpen(row) : undefined}
                  onKeyDown={onRowOpen ? (e) => { if (e.key === "Enter" && e.target === e.currentTarget) onRowOpen(row); } : undefined}
                  className={`border-t border-sw-line ${onRowOpen ? "cursor-pointer hover:bg-sw-surface" : ""}`}
                >
                  {columns.map((c) => (
                    <td key={c.id} className={`px-3 py-2 ${c.align === "right" ? "text-right font-mono" : ""}`}>
                      {c.cell ? c.cell(row) : String(c.accessor(row) ?? "—")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex items-center justify-between text-xs text-sw-muted">
        <span aria-live="polite">{processed.length} rows · page {page} of {pages}</span>
        <span className="flex gap-2">
          <button className={pager} disabled={page <= 1} onClick={() => update({ page: page - 1 })}>Previous</button>
          <button className={pager} disabled={page >= pages} onClick={() => update({ page: page + 1 })}>Next</button>
        </span>
      </div>
    </div>
  );
}
