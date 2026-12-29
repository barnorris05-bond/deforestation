"use client";

import { useMemo, useState } from "react";
import { buildConfusionCells } from "@/lib/analytics";
import EmptyState from "@/components/portal/EmptyState";
import StatusBadge from "@/components/portal/StatusBadge";
import type { ConfusionCell } from "@/types/metrics";

interface ConfusionMatrixProps {
  classes: string[];
  matrix: number[][];
  normalizedMatrix: number[][];
}

function cellKey(row: number, col: number): string {
  return `${row}-${col}`;
}

export default function ConfusionMatrix({
  classes,
  matrix,
  normalizedMatrix,
}: ConfusionMatrixProps) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const cells = useMemo(
    () => buildConfusionCells(classes, matrix, normalizedMatrix),
    [classes, matrix, normalizedMatrix]
  );
  const cellLookup = useMemo(
    () => new Map(cells.map((cell) => [cellKey(cell.row, cell.col), cell])),
    [cells]
  );
  const maxCount = useMemo(
    () => Math.max(1, ...matrix.flat().filter(Number.isFinite)),
    [matrix]
  );

  if (cells.length === 0) {
    return (
      <EmptyState
        title="Confusion matrix unavailable"
        message="The metrics payload did not contain a valid 10 by 10 confusion matrix."
      />
    );
  }

  const activeKey = hoveredKey ?? selectedKey;
  const activeCell: ConfusionCell | null = activeKey
    ? cellLookup.get(activeKey) ?? null
    : null;

  const handleSelect = (cell: ConfusionCell) => {
    setSelectedKey((current) =>
      current === cellKey(cell.row, cell.col)
        ? null
        : cellKey(cell.row, cell.col)
    );
  };

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
        <p className="font-mono text-[9px] uppercase tracking-[0.11em] text-[#76857F]">
          ROWS = TRUE CLASS · COLUMNS = PREDICTED CLASS · n ={" "}
          {cells.reduce((acc, cell) => acc + (cell.col === 0 ? cell.count : 0), 0)}
        </p>
        <div className="flex items-center gap-3 font-mono text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 border border-[#85B294]/50 bg-[#85B294]/25" />
            Correct diagonal
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 border border-[#D46A4C]/50 bg-[#D46A4C]/25" />
            Misclassification
          </span>
        </div>
      </div>

      <div className="overflow-x-auto border border-white/[0.08] bg-[#1A2429]">
        <table className="w-full min-w-[850px] border-collapse text-[10px]">
          <caption className="sr-only">
            Test-set confusion matrix for the ten EuroSAT classes. Rows are true
            classes and columns are predicted classes. Select a cell to inspect
            its count and row misclassification rate.
          </caption>
          <thead>
            <tr>
              <th
                scope="col"
                className="w-[128px] border-b border-r border-white/[0.08] p-2 text-left align-bottom font-mono text-[8px] font-bold uppercase tracking-[0.08em] text-[#76857F]"
              >
                True ↓ / Pred →
              </th>
              {classes.map((className) => (
                <th
                  key={className}
                  scope="col"
                  className="h-[104px] border-b border-white/[0.06] px-1 pb-2 align-bottom font-mono text-[8px] font-bold tracking-[0.02em] text-[#A5B2AC]"
                >
                  <span
                    className="inline-block whitespace-nowrap"
                    style={{
                      writingMode: "vertical-rl",
                      transform: "rotate(180deg)",
                    }}
                  >
                    {className}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {classes.map((trueClass, row) => (
              <tr key={trueClass}>
                <th
                  scope="row"
                  className="border-b border-r border-white/[0.06] bg-white/[0.02] px-2 py-1.5 text-left font-mono text-[9px] font-bold text-[#A5B2AC]"
                >
                  {trueClass}
                </th>
                {classes.map((predictedClass, col) => {
                  const cell =
                    cellLookup.get(cellKey(row, col)) ??
                    ({
                      row,
                      col,
                      trueClass,
                      predictedClass,
                      count: 0,
                      rowTotal: 0,
                      rowShare: 0,
                      rowMisclassificationRate: 0,
                      isDiagonal: row === col,
                    } satisfies ConfusionCell);
                  const key = cellKey(row, col);
                  const isSelected = selectedKey === key;
                  const isHovered = hoveredKey === key;
                  const intensity = cell.count / maxCount;
                  let background = "rgba(255,255,255,0.015)";
                  let color = "#76857F";
                  if (cell.isDiagonal) {
                    background = `rgba(133, 178, 148, ${0.05 + intensity * 0.46})`;
                    color = cell.count > 0 ? "#EEF2F0" : "#76857F";
                  } else if (cell.count > 0) {
                    background = `rgba(212, 106, 76, ${0.05 + intensity * 0.42})`;
                    color = "#F2DAD4";
                  }
                  return (
                    <td
                      key={key}
                      className="border-b border-r border-white/[0.04] p-0.5"
                    >
                      <button
                        type="button"
                        onClick={() => handleSelect(cell)}
                        onMouseEnter={() => setHoveredKey(key)}
                        onMouseLeave={() => setHoveredKey(null)}
                        onFocus={() => setHoveredKey(key)}
                        onBlur={() => setHoveredKey(null)}
                        aria-pressed={isSelected}
                        aria-label={`True ${cell.trueClass}, predicted ${cell.predictedClass}: ${cell.count} samples, ${(cell.rowShare * 100).toFixed(2)} percent of the true-class row${cell.isDiagonal ? ", correct" : ", misclassified"}`}
                        title={`${cell.trueClass} → ${cell.predictedClass}: ${cell.count}`}
                        className={`flex h-9 w-full min-w-[48px] items-center justify-center font-mono text-[10px] font-bold tabular-nums transition-[filter,box-shadow] duration-100 hover:brightness-125 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#EEF2F0] ${
                          isSelected
                            ? "shadow-[inset_0_0_0_1px_#EEF2F0]"
                            : isHovered
                              ? "shadow-[inset_0_0_0_1px_rgba(245,245,247,0.55)]"
                              : ""
                        }`}
                        style={{ backgroundColor: background, color }}
                      >
                        {cell.count}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div
        className="mt-3 border border-white/[0.08] bg-[#1A2429] p-3"
        aria-live="polite"
      >
        {activeCell ? (
          <div className="grid gap-3 sm:grid-cols-[1.2fr_1fr]">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-mono text-[11px] font-bold text-[#EEF2F0]">
                  {activeCell.trueClass}{" "}
                  <span className="text-[#76857F]">→</span>{" "}
                  {activeCell.predictedClass}
                </p>
                <StatusBadge tone={activeCell.isDiagonal ? "ok" : "error"}>
                  {activeCell.isDiagonal ? "Correct" : "Misclassified"}
                </StatusBadge>
                {selectedKey === cellKey(activeCell.row, activeCell.col) && (
                  <span className="font-mono text-[8px] uppercase tracking-[0.1em] text-[#76857F]">
                    Pinned
                  </span>
                )}
              </div>
              <p className="mt-1.5 font-mono text-[9px] leading-relaxed text-[#76857F]">
                {activeCell.isDiagonal
                  ? `${activeCell.count} of ${activeCell.rowTotal} ${activeCell.trueClass} tiles were classified correctly.`
                  : `${activeCell.count} of ${activeCell.rowTotal} ${activeCell.trueClass} tiles were misclassified as ${activeCell.predictedClass}.`}{" "}
                Click to pin this cell; click again to release.
              </p>
            </div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-2 font-mono text-[10px] sm:grid-cols-4">
              <div>
                <dt className="text-[8px] uppercase tracking-[0.1em] text-[#76857F]">
                  Samples
                </dt>
                <dd className="mt-0.5 font-bold text-[#EEF2F0]">
                  {activeCell.count}
                </dd>
              </div>
              <div>
                <dt className="text-[8px] uppercase tracking-[0.1em] text-[#76857F]">
                  Row total
                </dt>
                <dd className="mt-0.5 font-bold text-[#EEF2F0]">
                  {activeCell.rowTotal}
                </dd>
              </div>
              <div>
                <dt className="text-[8px] uppercase tracking-[0.1em] text-[#76857F]">
                  Row share
                </dt>
                <dd className="mt-0.5 font-bold text-[#EEF2F0]">
                  {(activeCell.rowShare * 100).toFixed(2)}%
                </dd>
              </div>
              <div>
                <dt className="text-[8px] uppercase tracking-[0.1em] text-[#76857F]">
                  Row error rate
                </dt>
                <dd className="mt-0.5 font-bold text-[#D4A359]">
                  {(activeCell.rowMisclassificationRate * 100).toFixed(2)}%
                </dd>
              </div>
            </dl>
          </div>
        ) : (
          <p className="font-mono text-[10px] leading-relaxed text-[#76857F]">
            Hover or select any cell to inspect the true class, predicted class,
            sample count, row share and row-wise misclassification rate. The
            matrix contains all{" "}
            {classes.length * classes.length} cells for the{" "}
            {classes.length} EuroSAT classes.
          </p>
        )}
      </div>
    </div>
  );
}
