import React from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/shell/AppShell";
import { LiveBadges } from "@/components/shell/LiveBadges";
import { QueryProvider } from "@/components/shell/QueryProvider";
import { getSession } from "@/server/session";
import "./app.css";

export const dynamic = "force-dynamic";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const session = getSession();
  if (!session) redirect("/login");
  return (
    <QueryProvider>
      <LiveBadges />
      <AppShell role={session.role} workspaceName={session.workspaceName}>
        {children}
      </AppShell>
    </QueryProvider>
  );
}
