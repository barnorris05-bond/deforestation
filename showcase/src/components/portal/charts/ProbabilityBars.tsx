import type { ProbabilityRow } from "@/types/prediction";

interface ProbabilityBarsProps {
  rows: ProbabilityRow[];
  normalized: boolean;
  caption?: string;
}

const CLASS_COLORS: Record<string, string> = {
  Forest: "#7DA88B",
  HerbaceousVegetation: "#9FC0A9",
  AnnualCrop: "#D4A359",
  Pasture: "#D4A359",
  PermanentCrop: "#E0C08A",
  Highway: "#E58C74",
  Industrial: "#D46A4C",
  Residential: "#D46A4C",
  River: "#8FA3AD",
  SeaLake: "#B4BFBA",
};

export default function ProbabilityBars({
  rows,
  normalized,
  caption,
}: ProbabilityBarsProps) {
  const hasValues = rows.some((row) => row.probability !== null);
  return (
    <div className="min-w-0">
      <ul className="space-y-2" aria-label="EuroSAT class probabilities">
        {rows.map((row) => {
          const value = row.probability;
          const pct = value === null ? 0 : Math.max(0, Math.min(1, value)) * 100;
          const color = CLASS_COLORS[row.className] ?? "#6C7974";
          return (
            <li key={row.className}>
              <div className="flex items-baseline justify-between gap-2 font-mono text-[10px]">
                <span className="flex min-w-0 items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="inline-block h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: color }}
                  />
                  <span className="truncate font-medium text-[#CFD8D4]">
                    {row.className}
                  </span>
                </span>
                <span
                  className={`shrink-0 font-bold tabular-nums ${
                    value === null ? "text-[#6C7974]" : "text-[#E6EAE8]"
                  }`}
                >
                  {value === null ? "not supplied" : `${pct.toFixed(2)}%`}
                </span>
              </div>
              {value === null ? (
                <div
                  className="mt-1 h-1.5 w-full border-t border-dashed border-white/10"
                  aria-hidden="true"
                />
              ) : (
                <div
                  className="mt-1 h-1.5 w-full overflow-hidden bg-white/[0.07]"
                  role="progressbar"
                  aria-label={`${row.className} probability`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(pct * 10) / 10}
                >
                  <div
                    className="h-full transition-[width] duration-500 ease-out motion-reduce:transition-none"
                    style={{ width: `${pct}%`, backgroundColor: color }}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-3 font-mono text-[9px] leading-relaxed text-[#6C7974]">
        {normalized
          ? caption ?? "Complete 10-class distribution renormalized to sum to 1.000."
          : hasValues
            ? caption ??
              "Partial distribution from a static sample: only the reported class confidence is available. Missing classes are not invented."
            : "No probability distribution is available for this selection."}
      </p>
    </div>
  );
}
