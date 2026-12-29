"use client";

import { useState } from "react";

interface ReliabilityDiagramProps {
  eceBefore: number;
  eceAfter: number;
  nllBefore: number;
  nllAfter: number;
  temperature: number;
  nBins: number;
}

type SeriesKey = "before" | "after";

const CHART = {
  width: 360,
  height: 268,
  left: 46,
  top: 18,
  plot: 196,
} as const;

export default function ReliabilityDiagram({
  eceBefore,
  eceAfter,
  nllBefore,
  nllAfter,
  temperature,
  nBins,
}: ReliabilityDiagramProps) {
  const [series, setSeries] = useState<SeriesKey>("after");
  const ticks = [0, 0.2, 0.4, 0.6, 0.8, 1];
  const x = (value: number) => CHART.left + value * CHART.plot;
  const y = (value: number) => CHART.top + (1 - value) * CHART.plot;

  const selected =
    series === "before"
      ? {
          label: "Uncalibrated ResNet50",
          ece: eceBefore,
          nll: nllBefore,
          color: "#D4A359",
        }
      : {
          label: "Temperature-scaled ResNet50",
          ece: eceAfter,
          nll: nllAfter,
          color: "#85B294",
        };

  const maxEce = Math.max(0.1, eceBefore, eceAfter);
  const eceRows = [
    {
      key: "before" as const,
      label: "Uncalibrated",
      value: eceBefore,
      color: "#D4A359",
    },
    {
      key: "after" as const,
      label: "Temperature-scaled",
      value: eceAfter,
      color: "#85B294",
    },
  ];

  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
      <div className="min-w-0">
        <svg
          viewBox={`0 0 ${CHART.width} ${CHART.height}`}
          className="h-auto w-full max-w-[520px]"
          role="img"
          aria-label={`Reliability diagram frame with an ideal y equals x reference line. Bin-level reliability curves are not available in the API payload. ECE before calibration is ${eceBefore.toFixed(4)}; ECE after temperature scaling is ${eceAfter.toFixed(4)} at T=${temperature.toFixed(4)}.`}
        >
          <rect
            x={CHART.left}
            y={CHART.top}
            width={CHART.plot}
            height={CHART.plot}
            fill="rgba(255,255,255,0.015)"
            stroke="rgba(255,255,255,0.14)"
            strokeWidth="0.8"
          />
          {ticks.map((tick) => (
            <g key={tick}>
              <line
                x1={x(tick)}
                y1={CHART.top}
                x2={x(tick)}
                y2={CHART.top + CHART.plot}
                stroke="rgba(255,255,255,0.07)"
                strokeWidth="0.6"
                strokeDasharray="2 3"
              />
              <line
                x1={CHART.left}
                y1={y(tick)}
                x2={CHART.left + CHART.plot}
                y2={y(tick)}
                stroke="rgba(255,255,255,0.07)"
                strokeWidth="0.6"
                strokeDasharray="2 3"
              />
              <text
                x={x(tick)}
                y={CHART.top + CHART.plot + 16}
                textAnchor="middle"
                className="fill-[#76857F] font-mono text-[8px]"
              >
                {tick.toFixed(1)}
              </text>
              <text
                x={CHART.left - 8}
                y={y(tick) + 2.5}
                textAnchor="end"
                className="fill-[#76857F] font-mono text-[8px]"
              >
                {tick.toFixed(1)}
              </text>
            </g>
          ))}

          <line
            x1={x(0)}
            y1={y(0)}
            x2={x(1)}
            y2={y(1)}
            stroke="#EEF2F0"
            strokeOpacity="0.7"
            strokeWidth="1.2"
            strokeDasharray="5 4"
          />
          <text
            x={x(0.72)}
            y={y(0.78)}
            textAnchor="middle"
            transform={`rotate(-45 ${x(0.72)} ${y(0.78)})`}
            className="fill-[#A5B2AC] font-mono text-[8px] uppercase tracking-[0.08em]"
          >
            Ideal y = x
          </text>

          <rect
            x={CHART.left + 18}
            y={CHART.top + 62}
            width={CHART.plot - 36}
            height="74"
            fill="rgba(17,24,28,0.82)"
            stroke="rgba(212,163,89,0.35)"
            strokeWidth="0.8"
          />
          <text
            x={x(0.5)}
            y={CHART.top + 86}
            textAnchor="middle"
            className="fill-[#E0C08A] font-mono text-[9px] font-bold uppercase tracking-[0.1em]"
          >
            Bin curves unavailable
          </text>
          <text
            x={x(0.5)}
            y={CHART.top + 102}
            textAnchor="middle"
            className="fill-[#C2D5C9] font-mono text-[7.5px]"
          >
            The payload has ECE and T, not reliability bins.
          </text>
          <text
            x={x(0.5)}
            y={CHART.top + 116}
            textAnchor="middle"
            className="fill-[#C2D5C9] font-mono text-[7.5px]"
          >
            No curve coordinates are invented.
          </text>

          <text
            x={CHART.left + CHART.plot / 2}
            y={CHART.height - 8}
            textAnchor="middle"
            className="fill-[#76857F] font-mono text-[8px] uppercase tracking-[0.12em]"
          >
            PREDICTED CONFIDENCE
          </text>
          <text
            x={12}
            y={CHART.top + CHART.plot / 2}
            textAnchor="middle"
            transform={`rotate(-90 12 ${CHART.top + CHART.plot / 2})`}
            className="fill-[#76857F] font-mono text-[8px] uppercase tracking-[0.12em]"
          >
            OBSERVED ACCURACY
          </text>
        </svg>
        <p className="mt-1 max-w-[520px] font-mono text-[9px] leading-relaxed text-[#76857F]">
          The diagram frame and ideal reference are shown. The API provides{" "}
          {nBins} calibration bins as a count only; it does not expose per-bin
          confidence or accuracy coordinates, so no calibrated or uncalibrated
          reliability curve can be plotted from this payload.
        </p>
      </div>

      <div className="flex min-w-0 flex-col gap-3">
        <div>
          <p className="telemetry-kicker mb-2 text-[#76857F]">
            VERIFIED ECE COMPARISON
          </p>
          <div className="space-y-1.5" role="group" aria-label="Select calibration series">
            {eceRows.map((row) => {
              const active = series === row.key;
              return (
                <button
                  key={row.key}
                  type="button"
                  onClick={() => setSeries(row.key)}
                  aria-pressed={active}
                  className={`flex w-full items-center justify-between gap-3 border px-2.5 py-2 text-left font-mono text-[10px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294] ${
                    active
                      ? "border-white/35 bg-white/[0.06]"
                      : "border-white/[0.08] bg-white/[0.02] hover:border-white/20"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="h-2 w-2"
                      style={{ backgroundColor: row.color }}
                    />
                    <span className="text-[#A5B2AC]">{row.label}</span>
                  </span>
                  <span className="font-bold tabular-nums text-[#EEF2F0]">
                    {row.value.toFixed(4)}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-3 space-y-2">
            {eceRows.map((row) => (
              <div key={`bar-${row.key}`}>
                <div className="flex items-center justify-between font-mono text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                  <span>{row.label}</span>
                  <span>{row.value.toFixed(4)}</span>
                </div>
                <div className="mt-1 h-2 w-full bg-white/[0.06]" aria-hidden="true">
                  <div
                    className="h-full transition-[width] duration-500 motion-reduce:transition-none"
                    style={{
                      width: `${Math.max(2, Math.min(100, (row.value / maxEce) * 100))}%`,
                      backgroundColor: row.color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="border border-white/[0.08] bg-[#11181c]/25 p-3 font-mono text-[10px]">
          <p className="text-[8px] font-bold uppercase tracking-[0.12em] text-[#76857F]">
            SELECTED SERIES
          </p>
          <p className="mt-1 font-bold" style={{ color: selected.color }}>
            {selected.label}
          </p>
          <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5">
            <div>
              <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                ECE
              </dt>
              <dd className="font-bold text-[#EEF2F0]">{selected.ece.toFixed(4)}</dd>
            </div>
            <div>
              <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                NLL
              </dt>
              <dd className="font-bold text-[#EEF2F0]">{selected.nll.toFixed(4)}</dd>
            </div>
            <div>
              <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                Temperature
              </dt>
              <dd className="font-bold text-[#EEF2F0]">
                {rowTemperature(selected.label, temperature)}
              </dd>
            </div>
            <div>
              <dt className="text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
                Bins
              </dt>
              <dd className="font-bold text-[#EEF2F0]">{nBins}</dd>
            </div>
          </dl>
          <p className="mt-2 text-[9px] leading-relaxed text-[#76857F]">
            Dataset-level test-split values. These are not recalculated from a
            single uploaded image.
          </p>
        </div>
      </div>
    </div>
  );
}

function rowTemperature(label: string, temperature: number): string {
  return label.startsWith("Uncalibrated")
    ? "1.0000 (raw argmax)"
    : temperature.toFixed(4);
}
