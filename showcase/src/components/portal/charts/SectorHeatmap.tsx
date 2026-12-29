"use client";

import { heatCategory, type RegionSector } from "@/lib/analytics";
import EmptyState from "@/components/portal/EmptyState";

interface SectorHeatmapProps {
  sectors: RegionSector[];
  selectedSectorId: string | null;
  onSelect: (sectorId: string | null) => void;
}

const HEAT_COLORS = {
  emerald: { rgb: "125, 168, 139", label: "Below 15%" },
  amber: { rgb: "212, 163, 89", label: "15–35%" },
  crimson: { rgb: "212, 106, 76", label: "Above 35%" },
} as const;

export default function SectorHeatmap({
  sectors,
  selectedSectorId,
  onSelect,
}: SectorHeatmapProps) {
  if (sectors.length === 0) {
    return (
      <EmptyState
        title="No regional sectors"
        message="The gap artifact did not include valid tile coordinates, so the regional sector matrix cannot be built."
      />
    );
  }

  const rowCount = Math.max(...sectors.map((sector) => sector.rowBand)) + 1;
  const colCount = Math.max(...sectors.map((sector) => sector.colBand)) + 1;
  const lookup = new Map(sectors.map((sector) => [sector.id, sector]));

  return (
    <div className="min-w-0">
      <div className="overflow-x-auto pb-1">
        <div
          className="grid min-w-[300px] gap-1"
          style={{
            gridTemplateColumns: `18px repeat(${colCount}, minmax(0, 1fr))`,
          }}
        >
          <span aria-hidden="true" />
          {Array.from({ length: colCount }, (_, col) => (
            <span
              key={`col-${col}`}
              className="pb-0.5 text-center font-mono text-[8px] font-bold tracking-[0.1em] text-[#76857F]"
            >
              C{col + 1}
            </span>
          ))}

          {Array.from({ length: rowCount }, (_, row) => (
            <div key={`row-${row}`} className="contents">
              <span className="flex items-center justify-center font-mono text-[8px] font-bold text-[#76857F]">
                R{row + 1}
              </span>
              {Array.from({ length: colCount }, (_, col) => {
                const sector = lookup.get(`sector-${row}-${col}`);
                if (!sector) {
                  return (
                    <span
                      key={`empty-${row}-${col}`}
                      className="min-h-[58px] border border-dashed border-white/[0.04] bg-white/[0.01]"
                      aria-hidden="true"
                    />
                  );
                }
                const category = heatCategory(sector.lossPercent);
                const palette = HEAT_COLORS[category];
                const selected = selectedSectorId === sector.id;
                const alpha = Math.min(
                  0.52,
                  0.12 + (Math.min(50, sector.lossPercent) / 50) * 0.42
                );
                return (
                  <button
                    key={sector.id}
                    type="button"
                    onClick={() => onSelect(selected ? null : sector.id)}
                    aria-pressed={selected}
                    aria-label={`Sector ${sector.label}, mean Hansen loss ${sector.lossPercent.toFixed(1)} percent, ${sector.alertCount} gap alerts across ${sector.tileCount} tiles, dominant ${sector.dominantQuadrant}`}
                    title={`${sector.label} · ${sector.tileCount} tiles · mean loss ${sector.lossPercent.toFixed(1)}% · ${sector.alertCount} gap alerts`}
                    className={`relative flex min-h-[58px] min-w-0 flex-col items-center justify-center border px-1 py-1.5 text-center transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#85B294] ${
                      selected
                        ? "border-[#EEF2F0] shadow-[0_0_0_1px_rgba(230,234,232,0.45)]"
                        : "border-white/[0.08] hover:border-white/30"
                    }`}
                    style={{
                      backgroundColor: `rgba(${palette.rgb}, ${alpha})`,
                    }}
                  >
                    <span className="font-mono text-[8px] font-medium uppercase tracking-[0.04em] text-white/70">
                      {sector.label}
                    </span>
                    <span className="mt-0.5 font-mono text-[11px] font-bold leading-none text-[#EEF2F0]">
                      {sector.lossPercent.toFixed(1)}%
                    </span>
                    {sector.alertCount > 0 && (
                      <span className="mt-1 inline-flex items-center rounded-full bg-[#11181c]/45 px-1.5 py-0.5 font-mono text-[7px] font-bold text-[#E0C08A]">
                        {sector.alertCount} alert{sector.alertCount === 1 ? "" : "s"}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-white/[0.06] pt-2 font-mono text-[8px] uppercase tracking-[0.08em] text-[#76857F]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 bg-[rgba(133,178,148,0.45)]" />
          Lichen: below 15%
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 bg-[rgba(212,163,89,0.5)]" />
          Ochre: 15–35%
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 bg-[rgba(212,106,76,0.55)]" />
          Terracotta: above 35%
        </span>
        <span className="basis-full text-[8px] normal-case tracking-normal text-[#76857F] sm:basis-auto">
          Colour = mean Hansen loss fraction per coordinate sector. 5×5 sectors are derived from the 15×15 tile grid; no named sub-basin data exists.
        </span>
      </div>
    </div>
  );
}
