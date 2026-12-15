"use client";

import { useId, useState } from "react";
import { Maximize2, Minus, Plus } from "lucide-react";

interface GradcamViewerProps {
  baseImage: string | null;
  baseAlt: string;
  overlayImage: string | null;
  leftLabel: string;
  rightLabel: string;
  overlayNote: string;
  rightUnavailableMessage: string;
  side?: "t1" | "t2" | null;
  onSideChange?: (side: "t1" | "t2") => void;
  leftMeta?: string;
}

export default function GradcamViewer({
  baseImage,
  baseAlt,
  overlayImage,
  leftLabel,
  rightLabel,
  overlayNote,
  rightUnavailableMessage,
  side = null,
  onSideChange,
  leftMeta,
}: GradcamViewerProps) {
  const [opacity, setOpacity] = useState(55);
  const [zoom, setZoom] = useState(1);
  const opacityId = useId();
  const hasOverlay = Boolean(overlayImage);

  const adjustZoom = (next: number) => {
    setZoom(Math.max(1, Math.min(4, next)));
  };

  return (
    <div className="min-w-0">
      <div className="max-h-[480px] overflow-auto border border-white/[0.1] bg-black">
        <div
          className="grid grid-cols-2 gap-px bg-white/10"
          style={{ width: `${zoom * 100}%` }}
        >
          <figure className="relative aspect-square min-w-0 overflow-hidden bg-[#040807]">
            <figcaption className="absolute left-2 top-2 z-10 max-w-[70%] border border-white/10 bg-[#040807]/90 px-2 py-1 font-mono text-[8px] font-bold uppercase tracking-[0.09em] text-[#D1FAE5]">
              {leftLabel}
            </figcaption>
            {side && onSideChange && (
              <div
                className="absolute right-2 top-2 z-10 flex border border-white/15 bg-[#040807]/90"
                role="group"
                aria-label="Select bi-temporal image side"
              >
                {(["t1", "t2"] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => onSideChange(item)}
                    aria-pressed={side === item}
                    className={`px-2 py-1 font-mono text-[8px] font-bold uppercase tracking-[0.08em] ${
                      side === item
                        ? "bg-[#10B981]/15 text-[#6EE7B7]"
                        : "text-[#64748B] hover:text-[#F0FDF4]"
                    }`}
                  >
                    {item.toUpperCase()}
                  </button>
                ))}
              </div>
            )}
            {baseImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={baseImage}
                alt={baseAlt}
                className="h-full w-full object-contain"
                draggable={false}
              />
            ) : (
              <div className="flex h-full items-center justify-center px-4 text-center font-mono text-[10px] text-[#64748B]">
                No RGB image selected.
              </div>
            )}
            {leftMeta && (
              <p className="absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/85 to-transparent px-2.5 pb-2 pt-6 font-mono text-[8px] leading-relaxed text-[#D1FAE5]">
                {leftMeta}
              </p>
            )}
          </figure>

          <figure className="relative aspect-square min-w-0 overflow-hidden bg-[#040807]">
            <figcaption className="absolute left-2 top-2 z-10 max-w-[74%] border border-white/10 bg-[#040807]/90 px-2 py-1 font-mono text-[8px] font-bold uppercase tracking-[0.09em] text-[#FCD34D]">
              {rightLabel}
            </figcaption>
            {hasOverlay && overlayImage ? (
              <>
                {baseImage && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={baseImage}
                    alt=""
                    aria-hidden="true"
                    className="absolute inset-0 h-full w-full object-contain"
                    draggable={false}
                  />
                )}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={overlayImage}
                  alt={`Grad-CAM activation overlay. ${overlayNote}`}
                  className="absolute inset-0 h-full w-full object-contain transition-opacity duration-150 motion-reduce:transition-none"
                  style={{ opacity: opacity / 100 }}
                  draggable={false}
                />
              </>
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-2 px-4 text-center">
                <span className="border border-dashed border-[#F59E0B]/35 px-2 py-1 font-mono text-[8px] font-bold uppercase tracking-[0.1em] text-[#FCD34D]">
                  Grad-CAM unavailable
                </span>
                <p className="max-w-[240px] font-mono text-[9px] leading-relaxed text-[#64748B]">
                  {rightUnavailableMessage}
                </p>
              </div>
            )}
          </figure>
        </div>
      </div>

      <div className="mt-3 grid gap-3 border border-white/[0.08] bg-black/25 p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <div className="min-w-0">
          <label
            htmlFor={opacityId}
            className="flex items-center justify-between gap-2 font-mono text-[9px] font-bold uppercase tracking-[0.1em] text-[#D1FAE5]"
          >
            <span>Grad-CAM overlay opacity</span>
            <output htmlFor={opacityId} className="text-[#F0FDF4]">
              {hasOverlay ? `${opacity}%` : "n/a"}
            </output>
          </label>
          <input
            id={opacityId}
            type="range"
            min={0}
            max={100}
            step={1}
            value={opacity}
            onChange={(event) => setOpacity(Number(event.target.value))}
            disabled={!hasOverlay}
            aria-valuetext={`${opacity} percent overlay opacity`}
            className="mt-2 w-full accent-[#10B981] disabled:cursor-not-allowed disabled:opacity-40"
          />
        </div>

        <div
          className="flex items-center gap-1"
          role="group"
          aria-label="Image zoom controls"
        >
          <button
            type="button"
            onClick={() => adjustZoom(zoom / 1.25)}
            disabled={zoom <= 1}
            aria-label="Zoom out"
            className="flex h-8 w-8 items-center justify-center border border-white/12 text-[#D1FAE5] hover:border-white/30 disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#10B981]"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <span className="min-w-[38px] text-center font-mono text-[9px] font-bold text-[#D1FAE5]">
            {zoom.toFixed(2)}×
          </span>
          <button
            type="button"
            onClick={() => adjustZoom(zoom * 1.25)}
            disabled={zoom >= 4}
            aria-label="Zoom in"
            className="flex h-8 w-8 items-center justify-center border border-white/12 text-[#D1FAE5] hover:border-white/30 disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#10B981]"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setOpacity(55);
            }}
            className="inline-flex h-8 items-center gap-1 border border-white/12 px-2.5 font-mono text-[8px] font-bold uppercase tracking-[0.08em] text-[#D1FAE5] hover:border-[#10B981]/40 hover:text-[#10B981] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#10B981]"
          >
            <Maximize2 className="h-3 w-3" />
            Fit
          </button>
        </div>
      </div>

      <p className="mt-2 font-mono text-[9px] leading-relaxed text-[#64748B]">
        {overlayNote}
      </p>
    </div>
  );
}
