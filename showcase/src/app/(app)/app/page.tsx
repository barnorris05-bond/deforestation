import { redirect } from "next/navigation";
import { defaultHref, findTab, findView, hrefFor, NAVIGATION } from "@/config/navigationConfig";
import { getSession } from "@/server/session";

type Search = Record<string, string | string[] | undefined>;

export default function AppIndex({ searchParams }: { searchParams: Search }) {
  const session = getSession();
  if (!session) redirect("/login");
  const tabId = typeof searchParams.tab === "string" ? searchParams.tab : "";
  const subId = typeof searchParams.sub === "string" ? searchParams.sub : "";

  const rest = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    if (key !== "tab" && key !== "sub" && typeof value === "string") rest.set(key, value);
  }
  const suffix = rest.size ? `?${rest.toString()}` : "";

  const view = findView(tabId, subId);
  if (view) redirect(`${hrefFor(view.tab.id, view.sub.id)}${suffix}`);
  const tab = findTab(tabId) ?? NAVIGATION[0]!;
  redirect(`${defaultHref(tab, session.role)}${suffix}`);
}
