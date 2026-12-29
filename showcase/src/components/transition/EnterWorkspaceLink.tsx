"use client";
import React, { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { TOKENS } from "@/config/tokens";
import { useAppStore, type AppTheme } from "@/state/appStore";
import { useTransitionStore } from "@/state/transitionStore";

export function EnterWorkspaceLink({
  theme,
  className,
  children,
  ariaLabel,
}: {
  theme: AppTheme;
  className?: string;
  children: React.ReactNode;
  ariaLabel?: string;
}) {
  const router = useRouter();
  useEffect(() => {
    router.prefetch("/app");
  }, [router]);

  const onClick = async (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    useTransitionStore.getState().cover(TOKENS[theme].bg);
    // Rehydrate first so saving the theme does not overwrite other stored preferences.
    await useAppStore.persist.rehydrate();
    useAppStore.setState({ theme });
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(
      () => {
        router.push("/app");
        window.setTimeout(() => useTransitionStore.getState().reveal(), 8000);
      },
      reduced ? 0 : 320,
    );
  };

  return (
    <Link href="/app" onClick={onClick} className={className} aria-label={ariaLabel}>
      {children}
    </Link>
  );
}
