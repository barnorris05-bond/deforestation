"use client";
import { useCallback, useMemo } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { findView } from "@/config/navigationConfig";

export type QueryKey =
  | "item" | "q" | "sort" | "page" | "view" | "range"
  | "project" | "category" | "status" | "severity" | "tier" | "kind"
  | "run" | "base" | "head" | "dataset" | "format"
  | "preset" | "input" | "output" | "crf" | "width" | "sharpen" | "source" | "actor" | "commit" | "action";
export type QueryPatch = Partial<Record<QueryKey, string | number | null>>;

export function useTabQuerySync() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const active = useMemo(() => {
    const [, , tabId = "", subId = ""] = pathname.split("/");
    return findView(tabId, subId);
  }, [pathname]);

  const get = useCallback((key: QueryKey) => searchParams.get(key), [searchParams]);

  const setParams = useCallback(
    (patch: QueryPatch, history: "push" | "replace" = "replace") => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(patch)) {
        if (value === null || value === undefined || value === "") next.delete(key);
        else next.set(key, String(value));
      }
      if (!("page" in patch) && Object.keys(patch).some((k) => k !== "item" && k !== "view" && k !== "page")) next.delete("page");
      const query = next.toString();
      const url = query ? `${pathname}?${query}` : pathname;
      // Native History API: Next 14.1+ syncs useSearchParams without a server round trip.
      if (history === "push") window.history.pushState(null, "", url);
      else window.history.replaceState(null, "", url);
    },
    [pathname, searchParams],
  );

  return { tab: active?.tab, sub: active?.sub, get, setParams };
}
