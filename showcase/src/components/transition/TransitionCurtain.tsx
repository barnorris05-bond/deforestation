"use client";
import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useTransitionStore } from "@/state/transitionStore";

export function TransitionCurtain() {
  const color = useTransitionStore((s) => s.color);
  const pathname = usePathname();
  const [last, setLast] = useState("#030605");

  useEffect(() => {
    if (color) setLast(color);
  }, [color]);

  useEffect(() => {
    if (pathname === "/") return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => useTransitionStore.getState().reveal());
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [pathname]);

  return (
    <div
      aria-hidden
      className="fixed inset-0 z-[100] transition-opacity duration-300 motion-reduce:transition-none"
      style={{ backgroundColor: color ?? last, opacity: color ? 1 : 0, pointerEvents: color ? "auto" : "none" }}
    />
  );
}
