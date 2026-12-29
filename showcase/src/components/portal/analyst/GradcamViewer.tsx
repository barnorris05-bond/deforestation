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
      <div className="max-h-[480px] overflow-auto border border-white/[0.1] bg-[#11181c]">
        <div
          className="grid grid-cols-2 gap-px bg-white/10"
          style={{ width: `${zoom * 100}%` }}
        >
          <figure className="relative aspect-square min-w-0 overflow-hidden bg-[#11181C]">
            <figcaption className="absolute left-2 top-2 z-10 max-w-[70%] border border-white/10 bg-[#11181C]/90 px-2 py-1 font-mono text-[8px] font-bold uppercase tracking-[0.09em] text-[#A5B2AC]">
              {leftLabel}
            </figcaption>
            {side && onSideChange && (
              <div
                className="absolute right-2 top-2 z-10 flex border border-white/15 bg-[#11181C]/90"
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
                        ? "bg-[#85B294]/15 text-[#A5B2AC]"
                        : "text-[#76857F] hover:text-[#EEF2F0]"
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
              <div className="flex h-full items-center justify-center px-4 text-center font-mono text-[10px] text-[#76857F]">
                No RGB image selected.
              </div>
            )}
            {leftMeta && (
              <p className="absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-[#11181c]/85 to-transparent px-2.5 pb-2 pt-6 font-mono text-[8px] leading-relaxed text-[#A5B2AC]">
                {leftMeta}
              </p>
            )}
          </figure>

          <figure className="relative aspect-square min-w-0 overflow-hidden bg-[#11181C]">
            <figcaption className="absolute left-2 top-2 z-10 max-w-[74%] border border-white/10 bg-[#11181C]/90 px-2 py-1 font-mono text-[8px] font-bold uppercase tracking-[0.09em] text-[#E0C08A]">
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
                <span className="border border-dashed border-[#D4A359]/35 px-2 py-1 font-mono text-[8px] font-bold uppercase tracking-[0.1em] text-[#E0C08A]">
                  Grad-CAM unavailable
                </span>
                <p className="max-w-[240px] font-mono text-[9px] leading-relaxed text-[#76857F]">
                  {rightUnavailableMessage}
                </p>
              </div>
            )}
          </figure>
        </div>
      </div>

      <div className="mt-3 grid gap-3 border border-white/[0.08] bg-[#11181c]/25 p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <div className="min-w-0">
          <label
            htmlFor={opacityId}
            className="flex items-center justify-between gap-2 font-mono text-[9px] font-bold uppercase tracking-[0.1em] text-[#A5B2AC]"
          >
            <span>Grad-CAM overlay opacity</span>
            <output htmlFor={opacityId} className="text-[#EEF2F0]">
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
            className="mt-2 w-full accent-[#85B294] disabled:cursor-not-allowed disabled:opacity-40"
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
            className="flex h-8 w-8 items-center justify-center border border-white/12 text-[#A5B2AC] hover:border-white/30 disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <span className="min-w-[38px] text-center font-mono text-[9px] font-bold text-[#A5B2AC]">
            {zoom.toFixed(2)}×
          </span>
          <button
            type="button"
            onClick={() => adjustZoom(zoom * 1.25)}
            disabled={zoom >= 4}
            aria-label="Zoom in"
            className="flex h-8 w-8 items-center justify-center border border-white/12 text-[#A5B2AC] hover:border-white/30 disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setOpacity(55);
            }}
            className="inline-flex h-8 items-center gap-1 border border-white/12 px-2.5 font-mono text-[8px] font-bold uppercase tracking-[0.08em] text-[#A5B2AC] hover:border-[#85B294]/40 hover:text-[#85B294] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85B294]"
          >
            <Maximize2 className="h-3 w-3" />
            Fit
          </button>
        </div>
      </div>

      <p className="mt-2 font-mono text-[9px] leading-relaxed text-[#76857F]">
        {overlayNote}
      </p>
    </div>
  );
}
