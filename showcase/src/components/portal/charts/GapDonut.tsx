"use client";

import { useState } from "react";
import { getQuadrantShares } from "@/lib/analytics";
import { QUADRANT_META, QUADRANT_ORDER } from "@/lib/portalData";
import type { QuadrantFilter, QuadrantId } from "@/types/gapAnalysis";

interface GapDonutProps {
  counts: Record<QuadrantId, number>;
  selected: QuadrantFilter;
  onSelect: (quadrant: QuadrantFilter) => void;
}

export default function GapDonut({
  counts,
  selected,
  onSelect,
}: GapDonutProps) {
  const [hovered, setHovered] = useState<QuadrantId | null>(null);
  const shares = getQuadrantShares(counts);
  const total = shares.reduce((acc, item) => acc + item.count, 0);
  const radius = 52;
  const cx = 78;
  const cy = 78;
  const circumference = 2 * Math.PI * radius;

  let offset = 0;
  const segments = shares.map((item) => {
    const length = item.share * circumference;
    const segment = {
      ...item,
      length,
      dashOffset: -offset,
    };
    offset += length;
    return segment;
  });

  const activeQuadrant: QuadrantId | null =
    hovered ?? (selected === "ALL" ? null : selected);
  const activeShare = activeQuadrant
    ? shares.find((item) => item.quadrant === activeQuadrant) ?? null
    : null;

  const handleSelect = (quadrant: QuadrantId) => {
    onSelect(selected === quadrant ? "ALL" : quadrant);
  };

  const summary = QUADRANT_ORDER.map((quadrant) => {
    const item = shares.find((entry) => entry.quadrant === quadrant);
    return `${quadrant} ${item?.count ?? 0} tiles`;
  }).join(", ");

  return (
    <figure className="flex min-w-0 flex-col items-center">
      <div className="relative w-full max-w-[210px]">
        <svg
          viewBox="0 0 156 156"
          className="mx-auto h-auto w-full"
          role="img"
          aria-label={`Spatial gap taxonomy donut. ${summary}. Total ${total} tiles.`}
        >
          <circle
            cx={cx}
            cy={cy}
            r={radius}
            fill="none"
            stroke="rgba(255,255,255,0.06)"
            strokeWidth="17"
          />
          <g transform={`rotate(-90 ${cx} ${cy})`}>
            {segments.map((segment) => {
              const meta = QUADRANT_META[segment.quadrant];
              if (segment.length <= 0) return null;
              return (
                <circle
                  key={segment.quadrant}
                  cx={cx}
                  cy={cy}
                  r={radius}
                  fill="none"
                  stroke={meta.color}
                  strokeWidth={hovered === segment.quadrant ? 20 : 16}
                  strokeDasharray={`${Math.max(0, segment.length - 1.2)} ${circumference}`}
                  strokeDashoffset={segment.dashOffset}
                  className="cursor-pointer transition-[stroke-width] duration-150"
                  onMouseEnter={() => setHovered(segment.quadrant)}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() => handleSelect(segment.quadrant)}
                  aria-hidden="true"
                />
              );
            })}
          </g>
          {total === 0 && (
            <circle
              cx={cx}
              cy={cy}
              r={radius}
              fill="none"
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="16"
              strokeDasharray="2 4"
            />
          )}
          <text
            x={cx}
            y={cy - 7}
            textAnchor="middle"
            className="fill-[#F5F5F7] font-mono text-[20px] font-bold"
          >
            {activeShare ? activeShare.quadrant : total}
          </text>
          <text
            x={cx}
            y={cy + 9}
            textAnchor="middle"
            className="fill-[#8A938E] font-mono text-[8px] uppercase tracking-[0.12em]"
          >
            {activeShare
              ? `${Math.round(activeShare.share * 1000) / 10}% of tiles`
              : total === 1
                ? "TILE"
                : "TILES"}
          </text>
          <text
            x={cx}
            y={cy + 22}
            textAnchor="middle"
            className="fill-[#C9D1CC] font-mono text-[7px] uppercase tracking-[0.1em]"
          >
            {activeShare ? activeShare.count : "GAP SAMPLE"}
          </text>
        </svg>
      </div>

      <figcaption className="mt-2 min-h-[16px] text-center font-mono text-[9px] text-[#A7B1AC]">
        {hovered ? (
          <span style={{ color: QUADRANT_META[hovered].color }}>
            {hovered} · {QUADRANT_META[hovered].label}
          </span>
        ) : selected !== "ALL" ? (
          <span style={{ color: QUADRANT_META[selected].color }}>
            Filter active: {selected} · click again to clear
          </span>
        ) : (
          "Hover or select a segment"
        )}
      </figcaption>

      <div className="mt-2 grid w-full grid-cols-2 gap-1.5" role="group" aria-label="Filter by gap quadrant">
        {shares.map((item) => {
          const meta = QUADRANT_META[item.quadrant];
          const active = selected === item.quadrant;
          return (
            <button
              key={item.quadrant}
              type="button"
              onClick={() => handleSelect(item.quadrant)}
              onMouseEnter={() => setHovered(item.quadrant)}
              onMouseLeave={() => setHovered(null)}
              aria-pressed={active}
              className={`flex items-center justify-between gap-2 border px-2 py-1.5 text-left font-mono text-[9px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00FF88] ${
                active
                  ? "border-white/35 bg-white/[0.07]"
                  : "border-white/[0.08] bg-white/[0.02] hover:border-white/20"
              }`}
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="inline-block h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: meta.color }}
                />
                <span className="truncate text-[#DCE3DF]">
                  {item.quadrant} {meta.shortLabel}
                </span>
              </span>
              <span className="shrink-0 font-bold text-[#F5F5F7]">{item.count}</span>
            </button>
          );
        })}
      </div>
    </figure>
  );
}
