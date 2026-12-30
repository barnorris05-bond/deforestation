import React from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/shell/AppShell";
import { LiveBadges } from "@/components/shell/LiveBadges";
import { QueryProvider } from "@/components/shell/QueryProvider";
import { getSession } from "@/server/session";
import "./app.css";

export const dynamic = "force-dynamic";

const THEME_SYNC_SCRIPT = `try{var r=localStorage.getItem("bp-app-ui-v2");if(r){var p=JSON.parse(r);var t=p&&p.state&&p.state.theme;if(t==="orbital"||t==="editorial"){document.documentElement.dataset.theme=t;}}}catch(e){}`;

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const session = getSession();
  if (!session) redirect("/login");
  const nonce = headers().get("x-nonce") ?? undefined;
  return (
    <QueryProvider>
      <script nonce={nonce} dangerouslySetInnerHTML={{ __html: THEME_SYNC_SCRIPT }} />
      <LiveBadges />
      <AppShell role={session.role} workspaceName={session.workspaceName}>
        {children}
      </AppShell>
    </QueryProvider>
  );
}
