"use client";

import { useState } from "react";

interface TransitionBarChartProps {
  detections: number;
  hansenLoss: number;
  unreportedGap: number;
  t1Year: number;
  t2Year: number;
}

const CHART = {
  width: 460,
  height: 250,
  left: 42,
  right: 14,
  top: 20,
  bottom: 46,
} as const;

export default function TransitionBarChart({
  detections,
  hansenLoss,
  unreportedGap,
  t1Year,
  t2Year,
}: TransitionBarChartProps) {
  const [yearSelection, setYearSelection] = useState<string>("period");
  const [hovered, setHovered] = useState<number | null>(null);

  const years: string[] = ["period"];
  for (let year = t1Year; year <= t2Year; year++) years.push(String(year));

  const series = [
    {
      key: "dl",
      shortLabel: "ResNet50",
      fullLabel: "ResNet50 bi-temporal detections",
      value: detections,
      color: "#8FA3AD",
    },
    {
      key: "gfw",
      shortLabel: "Hansen GFC",
      fullLabel: "Hansen GFC baseline loss",
      value: hansenLoss,
      color: "#D4A359",
    },
    {
      key: "q2",
      shortLabel: "Q2 gap",
      fullLabel: "Verified unreported gap (Q2)",
      value: unreportedGap,
      color: "#D46A4C",
    },
  ];

  const maxValue = Math.max(1, ...series.map((item) => item.value));
  const niceMax =
    maxValue <= 5 ? 5 : Math.ceil(maxValue / 5) * 5;
  const plotLeft = CHART.left;
  const plotTop = CHART.top;
  const plotWidth = CHART.width - CHART.left - CHART.right;
  const plotHeight = CHART.height - CHART.top - CHART.bottom;
  const baselineY = plotTop + plotHeight;
  const step = plotWidth / series.length;
  const barWidth = Math.min(58, step * 0.44);
  const ticks = [0, 0.25, 0.5, 0.75, 1];

  const periodLabel = `${t1Year}–${t2Year}`;
  const selectedYearLabel =
    yearSelection === "period" ? periodLabel : yearSelection;

  const summary = `${selectedYearLabel}. ${series
    .map((item) => `${item.fullLabel}: ${item.value} tiles`)
    .join(". ")}.`;

  return (
    <div className="min-w-0">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-[9px] uppercase tracking-[0.11em] text-[#76857F]">
          OBSERVATION WINDOW · T1 {t1Year} → T2 {t2Year}
        </p>
        <div
          className="flex max-w-full items-center gap-1 overflow-x-auto pb-0.5"
          role="group"
          aria-label="Select chart year"
        >
          {years.map((year) => {
            const isPeriod = year === "period";
            const active = yearSelection === year;
            return (
              <button
                key={year}
                type="button"
                onClick={() => setYearSelection(year)}
                aria-pressed={active}
                className={`whitespace-nowrap border px-2 py-1 font-mono text-[9px] font-bold uppercase tracking-[0.08em] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294] ${
                  active
                    ? "border-[#85B294]/50 bg-[#85B294]/10 text-[#A5B2AC]"
                    : "border-white/10 text-[#76857F] hover:border-white/25 hover:text-[#EEF2F0]"
                }`}
              >
                {isPeriod ? periodLabel : year}
              </button>
            );
          })}
        </div>
      </div>

      {yearSelection !== "period" ? (
        <div className="flex min-h-[220px] flex-col items-center justify-center gap-2 border border-dashed border-white/12 bg-[#11181c]/20 p-5 text-center">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[#D4A359]">
            Annual series unavailable for {yearSelection}
          </p>
          <p className="max-w-md font-mono text-[10px] leading-relaxed text-[#76857F]">
            The available artifact holds one bi-temporal comparison for{" "}
            {t1Year} → {t2Year}. It has no per-year detection records. Choose{" "}
            {periodLabel} to view the verified counts.
          </p>
          <button
            type="button"
            onClick={() => setYearSelection("period")}
            className="mt-1 border border-[#85B294]/40 px-3 py-1.5 font-mono text-[9px] font-bold uppercase tracking-[0.1em] text-[#A5B2AC] hover:bg-[#85B294]/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
          >
            Return to {periodLabel}
          </button>
        </div>
      ) : (
        <>
          <svg
            viewBox={`0 0 ${CHART.width} ${CHART.height}`}
            className="h-auto w-full"
            role="img"
            aria-label={`Grouped bar chart. ${summary}`}
          >
            <title>{summary}</title>
            <text
              x={12}
              y={plotTop + plotHeight / 2}
              textAnchor="middle"
              transform={`rotate(-90 12 ${plotTop + plotHeight / 2})`}
              className="fill-[#76857F] font-mono text-[8px] uppercase tracking-[0.12em]"
            >
              TILES (n)
            </text>

            {ticks.map((tick) => {
              const y = plotTop + plotHeight - tick * plotHeight;
              const value = Math.round(niceMax * tick);
              return (
                <g key={tick}>
                  <line
                    x1={plotLeft}
                    y1={y}
                    x2={plotLeft + plotWidth}
                    y2={y}
                    stroke="rgba(255,255,255,0.08)"
                    strokeWidth="0.7"
                    strokeDasharray={tick === 0 ? undefined : "2 3"}
                  />
                  <text
                    x={plotLeft - 7}
                    y={y + 2.5}
                    textAnchor="end"
                    className="fill-[#76857F] font-mono text-[8px]"
                  >
                    {value}
                  </text>
                </g>
              );
            })}

            <line
              x1={plotLeft}
              y1={plotTop}
              x2={plotLeft}
              y2={baselineY}
              stroke="rgba(255,255,255,0.2)"
              strokeWidth="0.8"
            />

            {series.map((item, index) => {
              const centerX = plotLeft + step * (index + 0.5);
              const barHeight = (item.value / niceMax) * plotHeight;
              const y = baselineY - barHeight;
              const active = hovered === index;
              return (
                <g
                  key={item.key}
                  tabIndex={0}
                  role="img"
                  aria-label={`${item.fullLabel}: ${item.value} tiles in ${periodLabel}`}
                  onMouseEnter={() => setHovered(index)}
                  onMouseLeave={() => setHovered(null)}
                  onFocus={() => setHovered(index)}
                  onBlur={() => setHovered(null)}
                  className="cursor-default outline-none focus-visible:outline-none"
                >
                  <title>{`${item.fullLabel}: ${item.value} tiles`}</title>
                  <rect
                    x={centerX - step / 2}
                    y={plotTop}
                    width={step}
                    height={plotHeight}
                    fill={active ? "rgba(255,255,255,0.035)" : "transparent"}
                  />
                  <rect
                    x={centerX - barWidth / 2}
                    y={y}
                    width={barWidth}
                    height={Math.max(0, barHeight)}
                    fill={item.color}
                    fillOpacity={active ? 0.95 : 0.72}
                    stroke={active ? "#EEF2F0" : item.color}
                    strokeWidth={active ? 1.2 : 0.6}
                    rx="1"
                  />
                  <text
                    x={centerX}
                    y={Math.max(plotTop - 2, y - 5)}
                    textAnchor="middle"
                    className="fill-[#EEF2F0] font-mono text-[10px] font-bold"
                  >
                    {item.value}
                  </text>
                  <text
                    x={centerX}
                    y={baselineY + 16}
                    textAnchor="middle"
                    className="fill-[#A5B2AC] font-mono text-[8px] font-bold uppercase tracking-[0.06em]"
                  >
                    {item.shortLabel}
                  </text>
                </g>
              );
            })}

            <text
              x={plotLeft + plotWidth / 2}
              y={CHART.height - 8}
              textAnchor="middle"
              className="fill-[#76857F] font-mono text-[8px] uppercase tracking-[0.12em]"
            >
              DETECTION SOURCE
            </text>
          </svg>

          <div
            className="mt-1 flex min-h-[30px] flex-wrap items-center gap-x-4 gap-y-1 border border-white/[0.06] bg-[#11181c]/25 px-3 py-1.5 font-mono text-[9px] text-[#C2D5C9]"
            aria-live="polite"
          >
            {hovered !== null ? (
              <>
                <span
                  aria-hidden="true"
                  className="inline-block h-2 w-2"
                  style={{ backgroundColor: series[hovered].color }}
                />
                <span className="font-bold text-[#EEF2F0]">
                  {series[hovered].fullLabel}
                </span>
                <span>
                  {series[hovered].value} tiles ·{" "}
                  {((series[hovered].value / Math.max(1, 225)) * 100).toFixed(2)}% of 225 sample tiles
                </span>
              </>
            ) : (
              <>
                {series.map((item) => (
                  <span key={item.key} className="inline-flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="inline-block h-2 w-2"
                      style={{ backgroundColor: item.color }}
                    />
                    {item.fullLabel}
                  </span>
                ))}
                <span className="text-[#76857F]">Hover or focus a bar</span>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
