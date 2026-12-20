"use client";

import { useEffect, useRef } from "react";

const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789//_#";

interface TextScrambleProps {
  text: string;
  trigger: boolean;
  durationMs?: number;
  className?: string;
}

export default function TextScramble({
  text,
  trigger,
  durationMs = 600,
  className,
}: TextScrambleProps) {
  const spanRef = useRef<HTMLSpanElement | null>(null);
  const prevTriggerRef = useRef<boolean>(false);

  useEffect(() => {
    const el = spanRef.current;
    if (!el) return;

    if (!trigger) {
      prevTriggerRef.current = false;
      return;
    }

    // Animate only on transition false -> true (or initial mount when trigger === true)
    if (prevTriggerRef.current) return;
    prevTriggerRef.current = true;

    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      el.textContent = text;
      return;
    }

    let rafId = 0;
    const startTime = performance.now();
    const length = text.length;

    const frame = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const settledCount = Math.floor(progress * length);

      let out = "";
      for (let i = 0; i < length; i++) {
        const ch = text[i];
        if (ch === " " || ch === "\n") {
          out += ch;
        } else if (i < settledCount) {
          out += ch;
        } else {
          out += GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        }
      }
      el.textContent = out;

      if (progress < 1) {
        rafId = requestAnimationFrame(frame);
      } else {
        el.textContent = text;
      }
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [text, trigger, durationMs]);

  return (
    <span ref={spanRef} className={className}>
      {text}
    </span>
  );
}
