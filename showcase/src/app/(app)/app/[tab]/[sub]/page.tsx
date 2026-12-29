import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { SubtabView } from "@/components/views/SubtabView";
import { findView } from "@/config/navigationConfig";
import { can } from "@/config/rbac";
import { getSession } from "@/server/session";

interface Params { tab: string; sub: string }

export function generateMetadata({ params }: { params: Params }): Metadata {
  const view = findView(params.tab, params.sub);
  return { title: view ? `${view.sub.label} · ${view.tab.label}` : "Not found" };
}

export default function SubtabPage({ params }: { params: Params }) {
  const session = getSession();
  if (!session) redirect("/login");
  const view = findView(params.tab, params.sub);
  if (!view) notFound();
  return (
    <SubtabView
      tabId={view.tab.id}
      subId={view.sub.id}
      forbidden={!can(session.role, view.sub.permission)}
    />
  );
}
