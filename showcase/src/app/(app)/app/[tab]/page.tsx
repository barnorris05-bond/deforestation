import { notFound, redirect } from "next/navigation";
import { defaultHref, findTab } from "@/config/navigationConfig";
import { getSession } from "@/server/session";

export default function TabIndex({ params }: { params: { tab: string } }) {
  const session = getSession();
  if (!session) redirect("/login");
  const tab = findTab(params.tab);
  if (!tab) notFound();
  redirect(defaultHref(tab, session.role));
}
