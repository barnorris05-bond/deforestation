"use client";
import React, { Suspense } from "react";
import { DataTable, type Column, type TableState } from "@/components/ui/DataTable";
import { SlideOverDrawer } from "@/components/ui/SlideOverDrawer";
import { SKILLS, type SkillEntry } from "@/config/skillCatalog";
import { useTabQuerySync } from "@/hooks/useTabQuerySync";

const COLUMNS: Column<SkillEntry>[] = [
  { id: "id", header: "ID", accessor: (s) => s.id, sortable: true },
  { id: "slug", header: "Skill", accessor: (s) => s.slug, sortable: true },
  { id: "category", header: "Category", accessor: (s) => s.category, sortable: true },
];

function Catalog() {
  const { get, setParams } = useTabQuerySync();
  const [sortId, sortDir] = (get("sort") ?? "").split(":");
  const state: TableState = {
    query: get("q") ?? "",
    sort: sortId ? { id: sortId, dir: sortDir === "desc" ? "desc" : "asc" } : null,
    page: Number(get("page")) || 1,
  };
  const selected = SKILLS.find((s) => s.slug === get("item"));

  return (
    <>
      <DataTable
        caption="Agent skills"
        rows={SKILLS}
        columns={COLUMNS}
        rowKey={(s) => s.id}
        state={state}
        onStateChange={(next) =>
          setParams({
            q: next.query,
            sort: next.sort ? `${next.sort.id}:${next.sort.dir}` : null,
            page: next.page > 1 ? next.page : null,
          })
        }
        onRowOpen={(s) => setParams({ item: s.slug }, "push")}
      />
      <SlideOverDrawer open={!!selected} title={selected?.slug ?? ""} onClose={() => setParams({ item: null })}>
        {selected && (
          <dl className="grid grid-cols-[8rem_1fr] gap-2 text-sm">
            <dt className="text-sw-muted">Module ID</dt><dd className="font-mono">{selected.id}</dd>
            <dt className="text-sw-muted">Category</dt><dd>{selected.category}</dd>
            <dt className="text-sw-muted">Path</dt><dd className="break-all font-mono">{`~/.claude/skills/${selected.slug}/SKILL.md`}</dd>
          </dl>
        )}
      </SlideOverDrawer>
    </>
  );
}

export function SkillCatalogView() {
  return (
    <Suspense fallback={<DataTable caption="Agent skills" rows={[]} columns={COLUMNS} rowKey={(s) => s.id} loading />}>
      <Catalog />
    </Suspense>
  );
}
